import { and, eq, inArray } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { QuestionStatus } from "@/contracts/enums";
import type { SessionUser } from "@/contracts/session";
import { getDb, getPool } from "@/db/client";
import { classes, doubtVotes, doubts, lectures, memberships, questions, users } from "@/db/schema";
import { getSession } from "@/server/auth/session";
import { findMyQuestion } from "@/server/questions/my-questions";
import { shareQuestion } from "@/server/questions/share-question";
import { DELETE as removeDoubt } from "./route";

vi.mock("@/server/auth/session", () => ({ getSession: vi.fn() }));

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testDatabaseUrl)("DELETE /api/doubts/[doubtId] against a real database", () => {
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

  async function classWithLecture(teacher: SessionUser) {
    const code = crypto.randomUUID().replaceAll("-", "").slice(0, 6).toUpperCase();
    const [klass] = await getDb()
      .insert(classes)
      .values({ name: "7-B", code, teacherId: teacher.userId })
      .returning({ id: classes.id });
    const [lecture] = await getDb()
      .insert(lectures)
      .values({ classId: klass!.id, topic: "Nutrition in Plants", status: "published", publishedAt: new Date() })
      .returning({ id: lectures.id });
    return { classId: klass!.id, lectureId: lecture!.id };
  }

  async function joinedStudent(classId: string, name: string) {
    const student = await createUser(name, "student");
    await getDb().insert(memberships).values({ classId, userId: student.userId });
    return student;
  }

  async function sharedDoubt(
    { classId, lectureId }: { classId: string; lectureId: string },
    author: SessionUser,
    status: QuestionStatus,
  ) {
    const [question] = await getDb()
      .insert(questions)
      .values({
        classId,
        lectureId,
        studentId: author.userId,
        heardText: "why do leaves have pores",
        finalText: "why do leaves have pores",
        answer: "Air moves through the pores.",
        status: "answered",
      })
      .returning({ id: questions.id });
    const shared = await shareQuestion(question!.id, author.userId, "Why do leaves have pores?");
    if (shared.kind !== "shared") throw new Error(`sharing returned ${shared.kind}`);
    await getDb().update(questions).set({ status }).where(eq(questions.id, question!.id));
    const [doubt] = await getDb().select({ id: doubts.id }).from(doubts).where(eq(doubts.questionId, question!.id));
    return { questionId: question!.id, doubtId: doubt!.id };
  }

  function remove(doubtId: string) {
    return removeDoubt(new Request("http://echo.test", { method: "DELETE" }), { params: Promise.resolve({ doubtId }) });
  }

  async function doubtExists(doubtId: string) {
    return (await getDb().select({ id: doubts.id }).from(doubts).where(eq(doubts.id, doubtId))).length === 1;
  }

  it("lets the author remove their doubt: its votes go and the question is private and still unclear", async () => {
    const teacher = await createUser("Ms Verma", "teacher");
    const lecture = await classWithLecture(teacher);
    const riya = await joinedStudent(lecture.classId, "Riya");
    const arjun = await joinedStudent(lecture.classId, "Arjun");
    const { questionId, doubtId } = await sharedDoubt(lecture, riya, "unclear");
    await getDb().insert(doubtVotes).values({ doubtId, userId: arjun.userId });
    actAs(riya);

    const response = await remove(doubtId);

    expect(response.status).toBe(204);
    expect(await doubtExists(doubtId)).toBe(false);
    expect(await getDb().select().from(doubtVotes).where(eq(doubtVotes.doubtId, doubtId))).toEqual([]);
    expect(await findMyQuestion(questionId, riya.userId)).toMatchObject({ sharedWithClass: false, status: "unclear" });
  });

  it("lets the class teacher hide a doubt, keeping the status the student gave the question", async () => {
    const teacher = await createUser("Ms Verma", "teacher");
    const lecture = await classWithLecture(teacher);
    const riya = await joinedStudent(lecture.classId, "Riya");
    const understood = await sharedDoubt(lecture, riya, "resolved");
    const unrated = await sharedDoubt(lecture, riya, "answered");
    actAs(teacher);

    const responses = [await remove(understood.doubtId), await remove(unrated.doubtId)];

    expect(responses.map((response) => response.status)).toEqual([204, 204]);
    expect(await findMyQuestion(understood.questionId, riya.userId)).toMatchObject({
      sharedWithClass: false,
      status: "resolved",
    });
    expect(await findMyQuestion(unrated.questionId, riya.userId)).toMatchObject({
      sharedWithClass: false,
      status: "answered",
    });
  });

  it("refuses a classmate who isn't the author with 403 and keeps the doubt", async () => {
    const teacher = await createUser("Ms Verma", "teacher");
    const lecture = await classWithLecture(teacher);
    const riya = await joinedStudent(lecture.classId, "Riya");
    const arjun = await joinedStudent(lecture.classId, "Arjun");
    const { doubtId } = await sharedDoubt(lecture, riya, "unclear");
    actAs(arjun);

    const response = await remove(doubtId);

    expect(response.status).toBe(403);
    expect(JSON.stringify(await response.json())).not.toContain(riya.userId);
    expect(await doubtExists(doubtId)).toBe(true);
  });

  it("answers 404 to an outsider, an author who left, another teacher and a bad id, and keeps the doubt", async () => {
    const teacher = await createUser("Ms Verma", "teacher");
    const lecture = await classWithLecture(teacher);
    const riya = await joinedStudent(lecture.classId, "Riya");
    const { doubtId } = await sharedDoubt(lecture, riya, "unclear");

    actAs(await createUser("Outsider", "student"));
    expect((await remove(doubtId)).status).toBe(404);
    actAs(await createUser("Mr Das", "teacher"));
    expect((await remove(doubtId)).status).toBe(404);
    expect((await remove("not-an-id")).status).toBe(404);
    await getDb()
      .delete(memberships)
      .where(and(eq(memberships.classId, lecture.classId), eq(memberships.userId, riya.userId)));
    actAs(riya);
    expect((await remove(doubtId)).status).toBe(404);
    actAs(null);
    expect((await remove(doubtId)).status).toBe(401);

    expect(await doubtExists(doubtId)).toBe(true);
  });
});
