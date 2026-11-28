import { inArray } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMBEDDING_DIMENSIONS, type LectureStatus } from "@/contracts/enums";
import { getDb, getPool } from "@/db/client";
import { classes, lectures, segments, users } from "@/db/schema";
import { findNearestPublishedSegments } from "./retrieval";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;

/** A unit vector with the given weights on the first few axes. */
function unitVector(weights: readonly number[]): number[] {
  const norm = Math.hypot(...weights);
  const vector = new Array<number>(EMBEDDING_DIMENSIONS).fill(0);
  weights.forEach((weight, axis) => (vector[axis] = weight / norm));
  return vector;
}

describe.skipIf(!TEST_DATABASE_URL)("findNearestPublishedSegments", () => {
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

  async function createClass(name: string) {
    const [teacher] = await getDb().insert(users).values({ name: `${name} teacher`, role: "teacher" }).returning();
    createdUserIds.push(teacher!.id);
    const code = crypto.randomUUID().replaceAll("-", "").slice(0, 6).toUpperCase();
    const [klass] = await getDb().insert(classes).values({ name, code, teacherId: teacher!.id }).returning();
    return klass!;
  }

  async function createLecture(
    classId: string,
    topic: string,
    status: LectureStatus,
    startedAt = new Date("2026-11-10T09:00:00.000Z"),
  ) {
    const [lecture] = await getDb().insert(lectures).values({ classId, topic, status, startedAt }).returning();
    return lecture!;
  }

  async function createSegment(lectureId: string, position: number, embedding: number[] | null) {
    const [segment] = await getDb()
      .insert(segments)
      .values({
        lectureId,
        position,
        startMs: position * 30_000,
        endMs: (position + 1) * 30_000,
        text: `segment ${position}`,
        transcription: "transcribed",
        audioPath: `lectures/${lectureId}/${position}.webm`,
        embedding,
      })
      .returning();
    return segment!;
  }

  it("returns the three most similar segments from the class's published lectures only, nearest first", async () => {
    const chemistry = await createClass("Chemistry");
    const physics = await createClass("Physics");
    const published = await createLecture(chemistry.id, "Le Chatelier's Principle", "published");
    const draft = await createLecture(chemistry.id, "Unpublished draft", "draft");
    const otherClassLecture = await createLecture(physics.id, "Optics", "published");

    const exactMatch = await createSegment(published.id, 0, unitVector([1, 0]));
    const close = await createSegment(published.id, 1, unitVector([1, 0.5]));
    const fartherAway = await createSegment(published.id, 2, unitVector([1, 1]));
    await createSegment(published.id, 3, unitVector([0, 1]));
    await createSegment(published.id, 4, null);
    await createSegment(draft.id, 0, unitVector([1, 0]));
    await createSegment(otherClassLecture.id, 0, unitVector([1, 0]));

    const nearest = await findNearestPublishedSegments(chemistry.id, unitVector([1, 0]));

    expect(nearest.map(({ reference }) => reference.segmentId)).toEqual([exactMatch.id, close.id, fartherAway.id]);
  });

  it("describes each segment with its lecture, start time, audio URL and text", async () => {
    const chemistry = await createClass("Chemistry");
    const published = await createLecture(chemistry.id, "Le Chatelier's Principle", "published");
    const segment = await createSegment(published.id, 2, unitVector([1, 0]));

    const [nearest] = await findNearestPublishedSegments(chemistry.id, unitVector([1, 0]));

    expect(nearest).toEqual({
      reference: {
        segmentId: segment.id,
        lectureId: published.id,
        lectureTopic: "Le Chatelier's Principle",
        lectureStartedAt: "2026-11-10T09:00:00.000Z",
        startMs: 60_000,
        audioUrl: `/api/audio/lectures/${published.id}/2.webm`,
      },
      text: "segment 2",
    });
  });

  it("returns nothing when the class has no embedded segments in a published lecture", async () => {
    const chemistry = await createClass("Chemistry");
    const published = await createLecture(chemistry.id, "Le Chatelier's Principle", "published");
    const draft = await createLecture(chemistry.id, "Unpublished draft", "draft");
    await createSegment(published.id, 0, null);
    await createSegment(draft.id, 0, unitVector([1, 0]));

    expect(await findNearestPublishedSegments(chemistry.id, unitVector([1, 0]))).toEqual([]);
  });

  it("adds the nearest segment of a lecture the top three don't come from", async () => {
    const chemistry = await createClass("Chemistry");
    const today = await createLecture(chemistry.id, "Le Chatelier's Principle", "published");
    const earlier = await createLecture(chemistry.id, "Equilibrium basics", "published", new Date("2026-10-29T04:30:00.000Z"));
    const unrelated = await createLecture(chemistry.id, "Atomic structure", "published");

    const first = await createSegment(today.id, 0, unitVector([1, 0]));
    const second = await createSegment(today.id, 1, unitVector([1, 0.1]));
    const third = await createSegment(today.id, 2, unitVector([1, 0.2]));
    await createSegment(today.id, 3, unitVector([1, 0.3]));
    await createSegment(earlier.id, 0, unitVector([1, 0.9]));
    const earlierNearest = await createSegment(earlier.id, 1, unitVector([1, 0.5]));
    await createSegment(unrelated.id, 0, unitVector([0, 1]));

    const nearest = await findNearestPublishedSegments(chemistry.id, unitVector([1, 0]));

    expect(nearest.map(({ reference }) => reference.segmentId)).toEqual([
      first.id,
      second.id,
      third.id,
      earlierNearest.id,
    ]);
    expect(nearest[3]!.reference).toMatchObject({ lectureId: earlier.id, lectureStartedAt: "2026-10-29T04:30:00.000Z" });
  });

  it("adds no fourth segment when the top three already span every lecture", async () => {
    const chemistry = await createClass("Chemistry");
    const today = await createLecture(chemistry.id, "Le Chatelier's Principle", "published");
    const earlier = await createLecture(chemistry.id, "Equilibrium basics", "published");
    await createSegment(today.id, 0, unitVector([1, 0]));
    await createSegment(earlier.id, 0, unitVector([1, 0.1]));
    await createSegment(today.id, 1, unitVector([1, 0.2]));
    await createSegment(today.id, 2, unitVector([1, 0.3]));
    await createSegment(earlier.id, 1, unitVector([1, 0.4]));

    const nearest = await findNearestPublishedSegments(chemistry.id, unitVector([1, 0]));

    expect(nearest).toHaveLength(3);
  });

  it("never takes the fourth segment from a draft lecture or another class", async () => {
    const chemistry = await createClass("Chemistry");
    const physics = await createClass("Physics");
    const today = await createLecture(chemistry.id, "Le Chatelier's Principle", "published");
    const draft = await createLecture(chemistry.id, "Unpublished draft", "draft");
    const otherClassLecture = await createLecture(physics.id, "Optics", "published");
    await createSegment(today.id, 0, unitVector([1, 0]));
    await createSegment(today.id, 1, unitVector([1, 0.1]));
    await createSegment(today.id, 2, unitVector([1, 0.2]));
    await createSegment(today.id, 3, unitVector([1, 0.3]));
    await createSegment(draft.id, 0, unitVector([1, 0.05]));
    await createSegment(otherClassLecture.id, 0, unitVector([1, 0.05]));

    const nearest = await findNearestPublishedSegments(chemistry.id, unitVector([1, 0]));

    expect(nearest.map(({ reference }) => reference.lectureId)).toEqual([today.id, today.id, today.id]);
  });
});
