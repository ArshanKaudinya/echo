import { inArray } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb, getPool } from "@/db/client";
import { classes, keyMoments, lectures, memberships, users } from "@/db/schema";
import { getStudentLectureView } from "./student-lecture-view";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testDatabaseUrl)("the student lecture view against a real database", () => {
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

  async function createPublishedLectureWithStudent(): Promise<{ studentId: string; lectureId: string }> {
    const [teacher] = await getDb().insert(users).values({ name: "Ms. Verma", role: "teacher" }).returning({ id: users.id });
    const [student] = await getDb().insert(users).values({ name: "Aarav", role: "student" }).returning({ id: users.id });
    if (!teacher || !student) throw new Error("user insert returned nothing");
    createdUserIds.push(teacher.id, student.id);
    const code = Math.random().toString(36).slice(2, 8).toUpperCase().padEnd(6, "X");
    const [klass] = await getDb()
      .insert(classes)
      .values({ name: "Class 7-B", subject: "Science", code, teacherId: teacher.id })
      .returning({ id: classes.id });
    if (!klass) throw new Error("class insert returned nothing");
    await getDb().insert(memberships).values({ classId: klass.id, userId: student.id });
    const [lecture] = await getDb()
      .insert(lectures)
      .values({ classId: klass.id, topic: "Photosynthesis", status: "published", publishedAt: new Date() })
      .returning({ id: lectures.id });
    if (!lecture) throw new Error("lecture insert returned nothing");
    return { studentId: student.id, lectureId: lecture.id };
  }

  it("starts the student at the teacher's titled moments only, in lecture order", async () => {
    const { studentId, lectureId } = await createPublishedLectureWithStudent();
    await getDb()
      .insert(keyMoments)
      .values([
        { lectureId, atMs: 400_000, title: "Stomata" },
        { lectureId, atMs: 90_000, title: null },
        { lectureId, atMs: 30_000, title: "What leaves need" },
      ]);

    const view = await getStudentLectureView(lectureId, studentId);

    expect(view?.keyMoments.map(({ atMs, title }) => ({ atMs, title }))).toEqual([
      { atMs: 30_000, title: "What leaves need" },
      { atMs: 400_000, title: "Stomata" },
    ]);
  });

  it("has no Start here when the teacher marked moments but titled none", async () => {
    const { studentId, lectureId } = await createPublishedLectureWithStudent();
    await getDb().insert(keyMoments).values({ lectureId, atMs: 90_000, title: null });

    const view = await getStudentLectureView(lectureId, studentId);

    expect(view?.keyMoments).toEqual([]);
  });
});
