import { eq, inArray } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LectureStatus } from "@/contracts/enums";
import { getDb, getPool } from "@/db/client";
import { classes, glossaryTerms, lectures, segments, users } from "@/db/schema";
import { listClassTerms, readLectureTranscript, replaceLectureTerms } from "./glossary-store";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testDatabaseUrl)("glossary store against a real database", () => {
  const createdUserIds: string[] = [];

  beforeEach(() => {
    vi.stubEnv("DATABASE_URL", testDatabaseUrl);
  });

  afterEach(async () => {
    await getDb().delete(users).where(inArray(users.id, createdUserIds.splice(0)));
  });

  afterAll(async () => {
    await getPool().end();
  });

  async function createClass(): Promise<string> {
    const [teacher] = await getDb().insert(users).values({ name: "Mrs Iyer", role: "teacher" }).returning();
    if (!teacher) throw new Error("user insert returned nothing");
    createdUserIds.push(teacher.id);
    const code = Math.random().toString(36).slice(2, 8).toUpperCase().padEnd(6, "X");
    const [row] = await getDb().insert(classes).values({ name: "Chemistry", code, teacherId: teacher.id }).returning();
    if (!row) throw new Error("class insert returned nothing");
    return row.id;
  }

  async function createLecture(classId: string, status: LectureStatus, publishedAt: Date | null = null) {
    const [row] = await getDb().insert(lectures).values({ classId, topic: "Equilibrium", status, publishedAt }).returning();
    if (!row) throw new Error("lecture insert returned nothing");
    return { id: row.id, classId };
  }

  async function termsOf(lectureId: string): Promise<string[]> {
    const rows = await getDb().select({ term: glossaryTerms.term }).from(glossaryTerms).where(eq(glossaryTerms.lectureId, lectureId));
    return rows.map((row) => row.term).sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" }));
  }

  it("stores a term once per class whatever its case, under the lecture that first had it", async () => {
    const classId = await createClass();
    const first = await createLecture(classId, "published", new Date("2026-10-01T10:00:00Z"));
    const second = await createLecture(classId, "published", new Date("2026-10-08T10:00:00Z"));

    await replaceLectureTerms(first, ["Le Chatelier", "Catalyst"]);
    await replaceLectureTerms(second, ["catalyst", "CATALYST", "enthalpy"]);

    expect(await termsOf(first.id)).toEqual(["Catalyst", "Le Chatelier"]);
    expect(await termsOf(second.id)).toEqual(["enthalpy"]);
    expect(await listClassTerms(classId)).toEqual(["enthalpy", "Catalyst", "Le Chatelier"]);
  });

  it("replaces a lecture's own terms on a rebuild and records when it was built", async () => {
    const classId = await createClass();
    const lecture = await createLecture(classId, "published", new Date());

    await replaceLectureTerms(lecture, ["catalyst", "enthalpy"]);
    await replaceLectureTerms(lecture, ["entropy"]);
    const [row] = await getDb().select({ glossaryBuiltAt: lectures.glossaryBuiltAt }).from(lectures).where(eq(lectures.id, lecture.id));

    expect(await termsOf(lecture.id)).toEqual(["entropy"]);
    expect(row?.glossaryBuiltAt).toBeInstanceOf(Date);
  });

  it("marks an empty glossary as built", async () => {
    const classId = await createClass();
    const lecture = await createLecture(classId, "published", new Date());

    await replaceLectureTerms(lecture, []);
    const [row] = await getDb().select({ glossaryBuiltAt: lectures.glossaryBuiltAt }).from(lectures).where(eq(lectures.id, lecture.id));

    expect(await termsOf(lecture.id)).toEqual([]);
    expect(row?.glossaryBuiltAt).toBeInstanceOf(Date);
  });

  it("lists only terms from published lectures", async () => {
    const classId = await createClass();
    const published = await createLecture(classId, "published", new Date());
    const draft = await createLecture(classId, "draft");
    await replaceLectureTerms(published, ["Le Chatelier"]);
    await replaceLectureTerms(draft, ["van 't Hoff factor"]);

    expect(await listClassTerms(classId)).toEqual(["Le Chatelier"]);
  });

  it("deletes a lecture's terms with the lecture", async () => {
    const classId = await createClass();
    const lecture = await createLecture(classId, "published", new Date());
    await replaceLectureTerms(lecture, ["Le Chatelier", "catalyst"]);

    await getDb().delete(lectures).where(eq(lectures.id, lecture.id));

    expect(await getDb().select().from(glossaryTerms).where(eq(glossaryTerms.classId, classId))).toEqual([]);
  });

  it("stores nothing for a lecture that no longer exists", async () => {
    const classId = await createClass();
    const lecture = await createLecture(classId, "published", new Date());
    await getDb().delete(lectures).where(eq(lectures.id, lecture.id));

    await replaceLectureTerms(lecture, ["catalyst"]);

    expect(await getDb().select().from(glossaryTerms).where(eq(glossaryTerms.classId, classId))).toEqual([]);
  });

  it("reads a lecture's transcribed text in recording order, skipping empty chunks", async () => {
    const classId = await createClass();
    const lecture = await createLecture(classId, "draft");
    await getDb()
      .insert(segments)
      .values([
        { lectureId: lecture.id, position: 1, startMs: 30_000, endMs: 60_000, text: "Then add a catalyst.", transcription: "transcribed", audioPath: "b" },
        { lectureId: lecture.id, position: 2, startMs: 60_000, endMs: 90_000, text: "", transcription: "failed", audioPath: "c" },
        { lectureId: lecture.id, position: 0, startMs: 0, endMs: 30_000, text: "Le Chatelier's principle.", transcription: "transcribed", audioPath: "a" },
      ]);

    expect(await readLectureTranscript(lecture.id)).toBe("Le Chatelier's principle.\nThen add a catalyst.");
  });
});
