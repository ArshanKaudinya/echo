import { inArray } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TeacherClassDoubt } from "@/contracts/teacher";
import { getDb, getPool } from "@/db/client";
import { classes, doubts, lectures, memberships, segments, transcriptLines, users } from "@/db/schema";
import { listTeacherClassDoubts } from "./teacher-class-doubts";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testDatabaseUrl)("listTeacherClassDoubts against a real database", () => {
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

  async function publishedLecture(teacherId: string, studentId: string) {
    const code = crypto.randomUUID().replaceAll("-", "").slice(0, 6).toUpperCase();
    const [klass] = await getDb().insert(classes).values({ name: "7-B", code, teacherId }).returning({ id: classes.id });
    await getDb().insert(memberships).values({ classId: klass!.id, userId: studentId });
    const [lecture] = await getDb()
      .insert(lectures)
      .values({ classId: klass!.id, topic: "Nutrition in Plants", status: "published", publishedAt: new Date() })
      .returning({ id: lectures.id });
    return { classId: klass!.id, lectureId: lecture!.id };
  }

  async function createLine(lectureId: string, startMs: number, text: string): Promise<string> {
    const [segment] = await getDb()
      .insert(segments)
      .values({
        lectureId,
        position: startMs,
        startMs,
        endMs: startMs + 5_000,
        text,
        transcription: "transcribed",
        audioPath: `lectures/${lectureId}/${startMs}.webm`,
      })
      .returning({ id: segments.id });
    const [line] = await getDb()
      .insert(transcriptLines)
      .values({ lectureId, segmentId: segment!.id, startMs, endMs: startMs + 5_000, text })
      .returning({ id: transcriptLines.id });
    return line!.id;
  }

  it("gives each doubt the line it was asked from, else the line Echo answered from, else none", async () => {
    const teacherId = await createUser("Ms Verma", "teacher");
    const authorId = await createUser("Aarav", "student");
    const { classId, lectureId } = await publishedLecture(teacherId, authorId);
    const pores = await createLine(lectureId, 40_000, "Leaves have tiny pores called stomata.");
    const gases = await createLine(lectureId, 45_000, "Air goes in and out through them.");
    const [askedFrom, answeredFrom, notCovered] = await getDb()
      .insert(doubts)
      .values([
        { classId, lectureId, authorId, text: "Explain this simply", contextLineId: gases, citedLineId: pores },
        { classId, lectureId, authorId, text: "Explain this simply", citedLineId: pores },
        { classId, lectureId, authorId, text: "What is a black hole?" },
      ])
      .returning({ id: doubts.id });

    const listed = await listTeacherClassDoubts(lectureId);

    expect(Object.fromEntries(listed.map((doubt) => [doubt.id, doubt.line]))).toEqual({
      [askedFrom!.id]: { id: gases, startMs: 45_000, text: "Air goes in and out through them." },
      [answeredFrom!.id]: { id: pores, startMs: 40_000, text: "Leaves have tiny pores called stomata." },
      [notCovered!.id]: null,
    });
    for (const doubt of listed) expect(TeacherClassDoubt.strict().parse(doubt)).toEqual(doubt);
  });
});
