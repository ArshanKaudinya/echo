import { and, eq, inArray } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb, getPool } from "@/db/client";
import { classes, lectureProgress, lectures, users } from "@/db/schema";
import { markOpened, saveProgress } from "./progress";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testDatabaseUrl)("lecture progress against a real database", () => {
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

  async function createStudentAndLecture(): Promise<{ studentId: string; lectureId: string }> {
    const [teacher] = await getDb().insert(users).values({ name: "Mrs Iyer", role: "teacher" }).returning({ id: users.id });
    const [student] = await getDb().insert(users).values({ name: "Asha", role: "student" }).returning({ id: users.id });
    if (!teacher || !student) throw new Error("user insert returned nothing");
    createdUserIds.push(teacher.id, student.id);
    const code = Math.random().toString(36).slice(2, 8).toUpperCase().padEnd(6, "X");
    const [klass] = await getDb()
      .insert(classes)
      .values({ name: "Class 10 B", code, teacherId: teacher.id })
      .returning({ id: classes.id });
    if (!klass) throw new Error("class insert returned nothing");
    const [lecture] = await getDb()
      .insert(lectures)
      .values({ classId: klass.id, topic: "Le Chatelier's Principle", status: "published", publishedAt: new Date() })
      .returning({ id: lectures.id });
    if (!lecture) throw new Error("lecture insert returned nothing");
    return { studentId: student.id, lectureId: lecture.id };
  }

  async function readProgress(studentId: string, lectureId: string) {
    return getDb()
      .select({ positionMs: lectureProgress.positionMs, updatedAt: lectureProgress.updatedAt })
      .from(lectureProgress)
      .where(and(eq(lectureProgress.userId, studentId), eq(lectureProgress.lectureId, lectureId)));
  }

  it("inserts the first position and overwrites it with the next, moving updated_at forward", async () => {
    const { studentId, lectureId } = await createStudentAndLecture();
    await saveProgress(studentId, lectureId, { positionMs: 15_000, listenedDeltaMs: 0 }, 120_000);
    const [first] = await readProgress(studentId, lectureId);
    await getDb()
      .update(lectureProgress)
      .set({ updatedAt: new Date("2026-01-01T00:00:00Z") })
      .where(and(eq(lectureProgress.userId, studentId), eq(lectureProgress.lectureId, lectureId)));

    await saveProgress(studentId, lectureId, { positionMs: 90_000, listenedDeltaMs: 0 }, 120_000);
    const rows = await readProgress(studentId, lectureId);

    expect(first?.positionMs).toBe(15_000);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.positionMs).toBe(90_000);
    expect(rows[0]?.updatedAt.getTime()).toBeGreaterThan(new Date("2026-01-01T00:00:00Z").getTime());
  });

  it("adds each save's listened time, never past the lecture's length", async () => {
    const { studentId, lectureId } = await createStudentAndLecture();

    await saveProgress(studentId, lectureId, { positionMs: 30_000, listenedDeltaMs: 30_000 }, 100_000);
    await saveProgress(studentId, lectureId, { positionMs: 60_000, listenedDeltaMs: 30_000 }, 100_000);
    const [afterTwoSaves] = await getDb()
      .select({ listenedMs: lectureProgress.listenedMs })
      .from(lectureProgress)
      .where(and(eq(lectureProgress.userId, studentId), eq(lectureProgress.lectureId, lectureId)));
    await saveProgress(studentId, lectureId, { positionMs: 100_000, listenedDeltaMs: 50_000 }, 100_000);
    const [capped] = await getDb()
      .select({ listenedMs: lectureProgress.listenedMs })
      .from(lectureProgress)
      .where(and(eq(lectureProgress.userId, studentId), eq(lectureProgress.lectureId, lectureId)));

    expect(afterTwoSaves?.listenedMs).toBe(60_000);
    expect(capped?.listenedMs).toBe(100_000);
  });

  it("marks an unopened lecture opened at position 0", async () => {
    const { studentId, lectureId } = await createStudentAndLecture();

    await markOpened(studentId, lectureId);

    expect(await readProgress(studentId, lectureId)).toEqual([{ positionMs: 0, updatedAt: expect.any(Date) }]);
  });

  it("keeps a saved position when the lecture is opened again", async () => {
    const { studentId, lectureId } = await createStudentAndLecture();
    await saveProgress(studentId, lectureId, { positionMs: 42_000, listenedDeltaMs: 0 }, 120_000);

    await markOpened(studentId, lectureId);

    expect(await readProgress(studentId, lectureId)).toEqual([{ positionMs: 42_000, updatedAt: expect.any(Date) }]);
  });
});
