import { inArray } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb, getPool } from "@/db/client";
import { classes, lectures, questions, segments, users } from "@/db/schema";
import { listTeacherLectures } from "./teacher-lectures";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testDatabaseUrl)("listTeacherLectures against a real database", () => {
  const createdUserIds: string[] = [];

  beforeEach(() => {
    vi.stubEnv("DATABASE_URL", testDatabaseUrl);
  });

  afterEach(async () => {
    const userIds = createdUserIds.splice(0);
    if (userIds.length > 0) await getDb().delete(users).where(inArray(users.id, userIds));
  });

  afterAll(async () => {
    await getPool().end();
  });

  async function createUser(name: string, role: "teacher" | "student"): Promise<string> {
    const [row] = await getDb().insert(users).values({ name, role }).returning({ id: users.id });
    createdUserIds.push(row!.id);
    return row!.id;
  }

  async function createClass(teacherId: string): Promise<string> {
    const code = crypto.randomUUID().replaceAll("-", "").slice(0, 6).toUpperCase();
    const [row] = await getDb().insert(classes).values({ name: "Physics", code, teacherId }).returning({ id: classes.id });
    return row!.id;
  }

  it("lists every lecture of the class, newest first, drafts and recordings included", async () => {
    const teacherId = await createUser("Mr Rao", "teacher");
    const classId = await createClass(teacherId);
    const otherClassId = await createClass(teacherId);
    const [published, draft, recording] = await getDb()
      .insert(lectures)
      .values([
        {
          classId,
          topic: "Newton's laws",
          status: "published",
          startedAt: new Date("2026-11-01T04:30:00Z"),
          publishedAt: new Date("2026-11-01T06:00:00Z"),
        },
        { classId, topic: "Friction", status: "draft", startedAt: new Date("2026-11-03T04:30:00Z") },
        { classId, topic: "Momentum", status: "recording", startedAt: new Date("2026-11-02T04:30:00Z") },
      ])
      .returning({ id: lectures.id });
    await getDb().insert(lectures).values({ classId: otherClassId, topic: "Optics", status: "published" });

    const summaries = await listTeacherLectures(classId);

    expect(summaries).toEqual([
      {
        id: draft!.id,
        classId,
        title: "Friction",
        status: "draft",
        startedAt: "2026-11-03T04:30:00.000Z",
        publishedAt: null,
        durationMs: 0,
        askCount: 0,
      },
      {
        id: recording!.id,
        classId,
        title: "Momentum",
        status: "recording",
        startedAt: "2026-11-02T04:30:00.000Z",
        publishedAt: null,
        durationMs: 0,
        askCount: 0,
      },
      {
        id: published!.id,
        classId,
        title: "Newton's laws",
        status: "published",
        startedAt: "2026-11-01T04:30:00.000Z",
        publishedAt: "2026-11-01T06:00:00.000Z",
        durationMs: 0,
        askCount: 0,
      },
    ]);
  });

  it("counts root questions about each lecture, not follow-ups, and measures it by its last segment", async () => {
    const teacherId = await createUser("Mr Rao", "teacher");
    const studentId = await createUser("Asha", "student");
    const classId = await createClass(teacherId);
    const [lecture] = await getDb()
      .insert(lectures)
      .values({ classId, topic: "Newton's laws", status: "published", publishedAt: new Date() })
      .returning({ id: lectures.id });
    await getDb()
      .insert(segments)
      .values([
        { lectureId: lecture!.id, position: 0, startMs: 0, endMs: 30_000, text: "Inertia.", transcription: "transcribed", audioPath: "a/0" },
        { lectureId: lecture!.id, position: 1, startMs: 30_000, endMs: 54_500, text: "Force.", transcription: "transcribed", audioPath: "a/1" },
      ]);
    const [root] = await getDb()
      .insert(questions)
      .values([
        { classId, studentId, lectureId: lecture!.id, heardText: "What is inertia?", finalText: "What is inertia?" },
        { classId, studentId, lectureId: lecture!.id, heardText: "What is force?", finalText: "What is force?" },
        { classId, studentId, heardText: "Unrelated", finalText: "Unrelated" },
      ])
      .returning({ id: questions.id });
    await getDb().insert(questions).values({
      classId,
      studentId,
      lectureId: lecture!.id,
      parentQuestionId: root!.id,
      followUpKind: "simpler",
      heardText: "Simpler please",
      finalText: "Simpler please",
    });

    const [summary] = await listTeacherLectures(classId);

    expect(summary).toMatchObject({ id: lecture!.id, askCount: 2, durationMs: 54_500 });
  });
});
