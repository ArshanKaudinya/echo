import { eq, inArray } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMBEDDING_DIMENSIONS } from "@/contracts/enums";
import { getDb, getPool } from "@/db/client";
import { classes, lectures, segments, transcriptLines, users } from "@/db/schema";
import { findLinesAround, findNearestLectureLines, lectureHasUncaptionedParts } from "./lecture-retrieval";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;

/** A unit vector with the given weights on the first few axes. */
function unitVector(weights: readonly number[]): number[] {
  const norm = Math.hypot(...weights);
  const vector = new Array<number>(EMBEDDING_DIMENSIONS).fill(0);
  weights.forEach((weight, axis) => (vector[axis] = weight / norm));
  return vector;
}

describe.skipIf(!TEST_DATABASE_URL)("lecture retrieval", () => {
  const createdUserIds: string[] = [];

  beforeEach(() => {
    vi.stubEnv("DATABASE_URL", TEST_DATABASE_URL);
  });

  afterEach(async () => {
    if (createdUserIds.length > 0) await getDb().delete(users).where(inArray(users.id, createdUserIds.splice(0)));
  });

  afterAll(async () => {
    vi.stubEnv("DATABASE_URL", TEST_DATABASE_URL);
    await getPool().end();
  });

  async function createClass() {
    const [teacher] = await getDb().insert(users).values({ name: "Ms Verma", role: "teacher" }).returning();
    createdUserIds.push(teacher!.id);
    const code = crypto.randomUUID().replaceAll("-", "").slice(0, 6).toUpperCase();
    const [klass] = await getDb().insert(classes).values({ name: "7-B", code, teacherId: teacher!.id }).returning();
    return klass!;
  }

  async function createLecture(classId: string, topic: string) {
    const [lecture] = await getDb().insert(lectures).values({ classId, topic, status: "published" }).returning();
    return lecture!;
  }

  async function createSegment(lectureId: string, position: number, embedding: number[] | null, lineTexts: string[]) {
    const startMs = position * 30_000;
    const [segment] = await getDb()
      .insert(segments)
      .values({
        lectureId,
        position,
        startMs,
        endMs: startMs + 30_000,
        text: lineTexts.join(" "),
        transcription: "transcribed",
        audioPath: `lectures/${lectureId}/${position}.webm`,
        embedding,
      })
      .returning();
    const lines = await getDb()
      .insert(transcriptLines)
      .values(
        lineTexts.map((text, index) => ({
          lectureId,
          segmentId: segment!.id,
          startMs: startMs + index * 5_000,
          endMs: startMs + (index + 1) * 5_000,
          text,
        })),
      )
      .returning();
    return lines.sort((a, b) => a.startMs - b.startMs);
  }

  describe("findNearestLectureLines", () => {
    it("returns the lines of this lecture's nearest segments only, in time order", async () => {
      const klass = await createClass();
      const plants = await createLecture(klass.id, "Nutrition in Plants");
      const animals = await createLecture(klass.id, "Nutrition in Animals");
      await createSegment(animals.id, 0, unitVector([1]), ["Animals eat plants."]);
      const [pores, gases] = await createSegment(plants.id, 1, unitVector([1, 0.1]), [
        "Leaves have stomata.",
        "Air goes through them.",
      ]);
      const [opening] = await createSegment(plants.id, 0, unitVector([1, 0.5]), ["Good morning."]);

      const lines = await findNearestLectureLines(plants.id, unitVector([1]));

      expect(lines.map((line) => line.text)).toEqual(["Good morning.", "Leaves have stomata.", "Air goes through them."]);
      expect(lines.map((line) => line.id)).toEqual([opening!.id, pores!.id, gases!.id]);
      expect(lines[1]).toEqual({ id: pores!.id, startMs: 30_000, endMs: 35_000, text: "Leaves have stomata." });
    });

    it("keeps only the RETRIEVAL_TOP_K nearest segments and skips segments without embeddings", async () => {
      const klass = await createClass();
      const plants = await createLecture(klass.id, "Nutrition in Plants");
      await createSegment(plants.id, 0, unitVector([1, 0.1]), ["Nearest."]);
      await createSegment(plants.id, 1, unitVector([1, 0.2]), ["Second."]);
      await createSegment(plants.id, 2, unitVector([1, 0.3]), ["Third."]);
      await createSegment(plants.id, 3, unitVector([0, 1]), ["Farthest."]);
      await createSegment(plants.id, 4, null, ["Not embedded."]);

      const lines = await findNearestLectureLines(plants.id, unitVector([1]));

      expect(lines.map((line) => line.text)).toEqual(["Nearest.", "Second.", "Third."]);
    });
  });

  describe("findLinesAround", () => {
    it("returns the line and three lines either side of it, across segments, in time order", async () => {
      const klass = await createClass();
      const plants = await createLecture(klass.id, "Nutrition in Plants");
      const first = await createSegment(plants.id, 0, null, ["a", "b", "c", "d", "e", "f"]);
      const second = await createSegment(plants.id, 1, null, ["g", "h", "i"]);

      const lines = await findLinesAround(plants.id, first[5]!.id);

      expect(lines.map((line) => line.text)).toEqual(["c", "d", "e", "f", "g", "h", "i"]);
      expect(lines[3]!.id).toBe(first[5]!.id);
      expect(lines[6]!.id).toBe(second[2]!.id);
    });

    it("stops at the start of the lecture", async () => {
      const klass = await createClass();
      const plants = await createLecture(klass.id, "Nutrition in Plants");
      const [first] = await createSegment(plants.id, 0, null, ["a", "b", "c", "d", "e"]);

      const lines = await findLinesAround(plants.id, first!.id);

      expect(lines.map((line) => line.text)).toEqual(["a", "b", "c", "d"]);
    });

    it("returns nothing for a line of another lecture", async () => {
      const klass = await createClass();
      const plants = await createLecture(klass.id, "Nutrition in Plants");
      const animals = await createLecture(klass.id, "Nutrition in Animals");
      await createSegment(plants.id, 0, null, ["Leaves have stomata."]);
      const [animalLine] = await createSegment(animals.id, 0, null, ["Animals eat plants."]);

      expect(await findLinesAround(plants.id, animalLine!.id)).toEqual([]);
    });
  });

  describe("lectureHasUncaptionedParts", () => {
    it("is false when every recorded part is captioned or silent", async () => {
      const klass = await createClass();
      const plants = await createLecture(klass.id, "Nutrition in Plants");
      await getDb().update(lectures).set({ recordedParts: 2 }).where(eq(lectures.id, plants.id));
      await createSegment(plants.id, 0, null, ["Leaves have stomata."]);
      await getDb().insert(segments).values({
        lectureId: plants.id,
        position: 1,
        startMs: 30_000,
        endMs: 60_000,
        text: "",
        transcription: "transcribed",
        audioPath: `lectures/${plants.id}/1.webm`,
      });

      expect(await lectureHasUncaptionedParts(plants.id)).toBe(false);
    });

    it("is true when a part failed transcription", async () => {
      const klass = await createClass();
      const plants = await createLecture(klass.id, "Nutrition in Plants");
      await createSegment(plants.id, 0, null, ["Leaves have stomata."]);
      await getDb().insert(segments).values({
        lectureId: plants.id,
        position: 1,
        startMs: 30_000,
        endMs: 60_000,
        text: "",
        transcription: "failed",
        audioPath: `lectures/${plants.id}/1.webm`,
      });

      expect(await lectureHasUncaptionedParts(plants.id)).toBe(true);
    });

    it("is true when a recorded part never arrived", async () => {
      const klass = await createClass();
      const plants = await createLecture(klass.id, "Nutrition in Plants");
      await getDb().update(lectures).set({ recordedParts: 3 }).where(eq(lectures.id, plants.id));
      await createSegment(plants.id, 0, null, ["Leaves have stomata."]);
      await createSegment(plants.id, 2, null, ["Air goes in and out."]);

      expect(await lectureHasUncaptionedParts(plants.id)).toBe(true);
    });
  });
});
