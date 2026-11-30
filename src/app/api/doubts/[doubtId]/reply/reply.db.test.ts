import { eq, inArray } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SessionUser } from "@/contracts/session";
import { TeacherClassDoubtResponse } from "@/contracts/teacher";
import { getDb, getPool } from "@/db/client";
import { classes, doubts, lectures, memberships, questions, users } from "@/db/schema";
import { getSession } from "@/server/auth/session";
import { listClassDoubts } from "@/server/doubts/class-doubts";
import { findMyQuestion } from "@/server/questions/my-questions";
import { shareQuestion } from "@/server/questions/share-question";
import { DELETE as removeReply, PUT as putReply } from "./route";

vi.mock("@/server/auth/session", () => ({ getSession: vi.fn() }));

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testDatabaseUrl)("PUT and DELETE /api/doubts/[doubtId]/reply against a real database", () => {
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

  function actAs(user: SessionUser | null) {
    vi.mocked(getSession).mockResolvedValue(user);
  }

  async function sharedDoubtIn7B(teacher: SessionUser, author: SessionUser) {
    const code = crypto.randomUUID().replaceAll("-", "").slice(0, 6).toUpperCase();
    const [klass] = await getDb()
      .insert(classes)
      .values({ name: "7-B", code, teacherId: teacher.userId })
      .returning({ id: classes.id });
    await getDb().insert(memberships).values({ classId: klass!.id, userId: author.userId });
    const [lecture] = await getDb()
      .insert(lectures)
      .values({ classId: klass!.id, topic: "Nutrition in Plants", status: "published", publishedAt: new Date() })
      .returning({ id: lectures.id });
    const [question] = await getDb()
      .insert(questions)
      .values({
        classId: klass!.id,
        lectureId: lecture!.id,
        studentId: author.userId,
        heardText: "why do leaves have pores",
        finalText: "why do leaves have pores",
        answer: "Air moves through the pores.",
      })
      .returning({ id: questions.id });
    await shareQuestion(question!.id, author.userId, "Why do leaves have pores?");
    const [doubt] = await getDb().select({ id: doubts.id }).from(doubts).where(eq(doubts.questionId, question!.id));
    return { lectureId: lecture!.id, questionId: question!.id, doubtId: doubt!.id };
  }

  function params(doubtId: string) {
    return { params: Promise.resolve({ doubtId }) };
  }

  function reply(doubtId: string, body: unknown) {
    return putReply(new Request("http://echo.test", { method: "PUT", body: JSON.stringify(body) }), params(doubtId));
  }

  function unreply(doubtId: string) {
    return removeReply(new Request("http://echo.test", { method: "DELETE" }), params(doubtId));
  }

  async function storedReply(doubtId: string) {
    const [row] = await getDb()
      .select({ text: doubts.teacherReply, repliedAt: doubts.teacherRepliedAt })
      .from(doubts)
      .where(eq(doubts.id, doubtId));
    return row;
  }

  it("saves the teacher's reply, which the class and the author's own question show", async () => {
    const teacher = await createUser("Ms Verma", "teacher");
    const riya = await createUser("Riya", "student");
    const { lectureId, questionId, doubtId } = await sharedDoubtIn7B(teacher, riya);
    actAs(teacher);

    const response = await reply(doubtId, { text: "  Stomata let carbon dioxide in for photosynthesis.  " });

    expect(response.status).toBe(200);
    const { doubt } = TeacherClassDoubtResponse.parse(await response.json());
    expect(doubt).toMatchObject({
      id: doubtId,
      text: "Why do leaves have pores?",
      teacherReply: { text: "Stomata let carbon dioxide in for photosynthesis.", repliedAt: expect.any(String) },
    });
    expect((await listClassDoubts(lectureId, riya.userId))[0]?.teacherReply).toEqual(doubt.teacherReply);
    expect((await findMyQuestion(questionId, riya.userId))?.teacherReply).toEqual(doubt.teacherReply);
  });

  it("replaces an earlier reply, and DELETE clears the reply and its time", async () => {
    const teacher = await createUser("Ms Verma", "teacher");
    const riya = await createUser("Riya", "student");
    const { doubtId } = await sharedDoubtIn7B(teacher, riya);
    actAs(teacher);
    await reply(doubtId, { text: "Stomata." });

    const replaced = await reply(doubtId, { text: "Stomata let gases in and out." });

    expect(TeacherClassDoubtResponse.parse(await replaced.json()).doubt.teacherReply?.text).toBe(
      "Stomata let gases in and out.",
    );

    const cleared = await unreply(doubtId);

    expect(cleared.status).toBe(200);
    expect(TeacherClassDoubtResponse.parse(await cleared.json()).doubt.teacherReply).toBeNull();
    expect(await storedReply(doubtId)).toEqual({ text: null, repliedAt: null });
  });

  it("refuses a student with 403 and another teacher with 404, leaving the reply alone", async () => {
    const teacher = await createUser("Ms Verma", "teacher");
    const riya = await createUser("Riya", "student");
    const { doubtId } = await sharedDoubtIn7B(teacher, riya);

    actAs(riya);
    expect((await reply(doubtId, { text: "I worked it out." })).status).toBe(403);
    expect((await unreply(doubtId)).status).toBe(403);
    actAs(await createUser("Mr Das", "teacher"));
    expect((await reply(doubtId, { text: "Stomata." })).status).toBe(404);
    expect((await unreply(doubtId)).status).toBe(404);

    expect(await storedReply(doubtId)).toEqual({ text: null, repliedAt: null });
  });

  it("answers 400 for an empty or over-long reply, 404 for a bad or unknown id, and 401 signed out", async () => {
    const teacher = await createUser("Ms Verma", "teacher");
    const riya = await createUser("Riya", "student");
    const { doubtId } = await sharedDoubtIn7B(teacher, riya);
    actAs(teacher);

    expect((await reply(doubtId, { text: "   " })).status).toBe(400);
    expect((await reply(doubtId, { text: "a".repeat(601) })).status).toBe(400);
    expect((await reply("not-an-id", { text: "Stomata." })).status).toBe(404);
    expect((await reply(crypto.randomUUID(), { text: "Stomata." })).status).toBe(404);
    expect((await unreply(crypto.randomUUID())).status).toBe(404);
    actAs(null);
    expect((await reply(doubtId, { text: "Stomata." })).status).toBe(401);

    expect(await storedReply(doubtId)).toEqual({ text: null, repliedAt: null });
  });
});
