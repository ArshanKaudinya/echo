import { eq, inArray } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SessionUser } from "@/contracts/session";
import { getDb, getPool } from "@/db/client";
import { classes, doubts, lectures, memberships, questions, segments, transcriptLines, users } from "@/db/schema";
import { getSession } from "@/server/auth/session";
import { findClassDoubt, listClassDoubts } from "@/server/doubts/class-doubts";
import { setTeacherReply } from "@/server/doubts/teacher-reply";
import { shareQuestion } from "@/server/questions/share-question";
import { listOpenClassDoubts } from "@/server/teacher/open-class-doubts";
import { findTeacherClassDoubt, listTeacherClassDoubts, setCleared } from "@/server/teacher/teacher-class-doubts";
import { PUT as putReply } from "./[doubtId]/reply/route";
import { PUT as addVote } from "./[doubtId]/vote/route";

vi.mock("@/server/auth/session", () => ({ getSession: vi.fn() }));

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testDatabaseUrl)("a shared doubt never carries its author's private answer", () => {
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

  async function createUser(name: string, role: SessionUser["role"]): Promise<SessionUser> {
    const [row] = await getDb().insert(users).values({ name, role }).returning({ id: users.id });
    createdUserIds.push(row!.id);
    return { userId: row!.id, name, role };
  }

  function actAs(user: SessionUser) {
    vi.mocked(getSession).mockResolvedValue(user);
  }

  it("keeps the answer out of the stored doubt and of every classmate and teacher read", async () => {
    const marker = `PRIVATE-MARKER-${crypto.randomUUID()}`;
    const teacher = await createUser("Ms Verma", "teacher");
    const riya = await createUser("Riya", "student");
    const arjun = await createUser("Arjun", "student");
    const code = crypto.randomUUID().replaceAll("-", "").slice(0, 6).toUpperCase();
    const [klass] = await getDb()
      .insert(classes)
      .values({ name: "7-B", code, teacherId: teacher.userId })
      .returning({ id: classes.id });
    const classId = klass!.id;
    await getDb()
      .insert(memberships)
      .values([
        { classId, userId: riya.userId },
        { classId, userId: arjun.userId },
      ]);
    const [lecture] = await getDb()
      .insert(lectures)
      .values({ classId, topic: "Nutrition in Plants", status: "published", publishedAt: new Date() })
      .returning({ id: lectures.id });
    const lectureId = lecture!.id;
    const [segment] = await getDb()
      .insert(segments)
      .values({
        lectureId,
        position: 0,
        startMs: 40_000,
        endMs: 45_000,
        text: "Leaves have tiny pores called stomata.",
        transcription: "transcribed",
        audioPath: "test/chunk.webm",
      })
      .returning({ id: segments.id });
    const [line] = await getDb()
      .insert(transcriptLines)
      .values({ lectureId, segmentId: segment!.id, startMs: 40_000, endMs: 45_000, text: "Leaves have tiny pores called stomata." })
      .returning({ id: transcriptLines.id });
    const [question] = await getDb()
      .insert(questions)
      .values({
        classId,
        lectureId,
        studentId: riya.userId,
        heardText: "why pores",
        finalText: "why pores",
        answer: `Air moves through the pores. ${marker}`,
        citedLineId: line!.id,
      })
      .returning({ id: questions.id });

    const shared = await shareQuestion(question!.id, riya.userId, "Why do leaves have pores?");
    if (shared.kind !== "shared") throw new Error(`sharing returned ${shared.kind}`);
    const [storedDoubt] = await getDb().select().from(doubts).where(eq(doubts.questionId, question!.id));
    const doubtId = storedDoubt!.id;

    actAs(arjun);
    const voteBody = await (
      await addVote(new Request("http://echo.test", { method: "PUT" }), { params: Promise.resolve({ doubtId }) })
    ).text();
    actAs(teacher);
    const replyBody = await (
      await putReply(new Request("http://echo.test", { method: "PUT", body: JSON.stringify({ text: "Stomata." }) }), {
        params: Promise.resolve({ doubtId }),
      })
    ).text();

    const peerAndTeacherReads = {
      storedDoubt,
      listedForClassmate: await listClassDoubts(lectureId, arjun.userId),
      listedForAuthor: await listClassDoubts(lectureId, riya.userId),
      foundForClassmate: await findClassDoubt(doubtId, arjun.userId),
      voteBody,
      replyBody,
      teacherList: await listTeacherClassDoubts(lectureId),
      teacherFind: await findTeacherClassDoubt(doubtId),
      openDoubts: await listOpenClassDoubts(classId),
      cleared: await setCleared(doubtId, teacher.userId, true),
      replied: await setTeacherReply(doubtId, teacher.userId, "Stomata let gases in."),
    };

    expect(storedDoubt).toMatchObject({ text: "Why do leaves have pores?", citedLineId: line!.id });
    expect(peerAndTeacherReads.listedForClassmate.map((doubt) => doubt.text)).toEqual(["Why do leaves have pores?"]);
    expect(peerAndTeacherReads.teacherFind?.text).toBe("Why do leaves have pores?");
    for (const [read, value] of Object.entries(peerAndTeacherReads)) {
      expect(JSON.stringify(value), read).not.toContain(marker);
      expect(JSON.stringify(value), read).not.toContain("Air moves through the pores.");
    }
  });
});
