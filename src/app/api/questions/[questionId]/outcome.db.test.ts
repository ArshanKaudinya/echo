import { and, eq, inArray } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { QuestionStatus } from "@/contracts/enums";
import type { SessionUser } from "@/contracts/session";
import { MyQuestionResponse } from "@/contracts/student";
import { getDb, getPool } from "@/db/client";
import { classes, doubts, lectures, memberships, questions, segments, transcriptLines, users } from "@/db/schema";
import { getSession } from "@/server/auth/session";
import { PATCH as rateAnswer } from "./route";

vi.mock("@/server/auth/session", () => ({ getSession: vi.fn(), endSession: vi.fn() }));

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testDatabaseUrl)("PATCH /api/questions/[questionId] against a real database", () => {
  const createdUserIds: string[] = [];

  beforeEach(() => {
    vi.stubEnv("DATABASE_URL", testDatabaseUrl);
  });

  afterEach(async () => {
    if (createdUserIds.length > 0) await getDb().delete(users).where(inArray(users.id, createdUserIds.splice(0)));
  });

  afterAll(async () => {
    vi.stubEnv("DATABASE_URL", testDatabaseUrl);
    await getPool().end();
  });

  async function createUser(name: string, role: SessionUser["role"]): Promise<SessionUser> {
    const [row] = await getDb().insert(users).values({ name, role }).returning();
    createdUserIds.push(row!.id);
    return { userId: row!.id, name, role };
  }

  async function answeredQuestion(asker: SessionUser, status: QuestionStatus = "answered") {
    const teacher = await createUser("Ms Verma", "teacher");
    const code = crypto.randomUUID().replaceAll("-", "").slice(0, 6).toUpperCase();
    const [klass] = await getDb().insert(classes).values({ name: "7-B", code, teacherId: teacher.userId }).returning();
    await getDb().insert(memberships).values({ classId: klass!.id, userId: asker.userId });
    const [lecture] = await getDb()
      .insert(lectures)
      .values({ classId: klass!.id, topic: "Nutrition in Plants", status: "published" })
      .returning();
    const [segment] = await getDb()
      .insert(segments)
      .values({
        lectureId: lecture!.id,
        position: 0,
        startMs: 40_000,
        endMs: 45_000,
        text: "Leaves have tiny pores called stomata.",
        transcription: "transcribed",
        audioPath: `lectures/${lecture!.id}/0.webm`,
      })
      .returning();
    const [line] = await getDb()
      .insert(transcriptLines)
      .values({
        lectureId: lecture!.id,
        segmentId: segment!.id,
        startMs: 40_000,
        endMs: 45_000,
        text: "Leaves have tiny pores called stomata.",
      })
      .returning();
    const [question] = await getDb()
      .insert(questions)
      .values({
        classId: klass!.id,
        studentId: asker.userId,
        lectureId: lecture!.id,
        heardText: "",
        finalText: "Why do leaves need stomata?",
        answer: "To let air in and out.",
        citedLineId: line!.id,
        status,
      })
      .returning();
    return { teacher, classId: klass!.id, lectureId: lecture!.id, lineId: line!.id, questionId: question!.id };
  }

  function actAs(user: SessionUser | null) {
    vi.mocked(getSession).mockResolvedValue(user);
  }

  function rate(questionId: string, body: unknown) {
    return rateAnswer(new Request("http://echo.test", { method: "PATCH", body: JSON.stringify(body) }), {
      params: Promise.resolve({ questionId }),
    });
  }

  it("refuses a signed-out visitor with 401", async () => {
    const { questionId } = await answeredQuestion(await createUser("Aarav", "student"));
    actAs(null);

    expect((await rate(questionId, { outcome: "understood" })).status).toBe(401);
  });

  it("refuses a teacher with 403", async () => {
    const { teacher, questionId } = await answeredQuestion(await createUser("Aarav", "student"));
    actAs(teacher);

    expect((await rate(questionId, { outcome: "understood" })).status).toBe(403);
  });

  it("hides another student's question with 404 and leaves it unchanged", async () => {
    const { questionId } = await answeredQuestion(await createUser("Aarav", "student"));
    actAs(await createUser("Diya", "student"));

    expect((await rate(questionId, { outcome: "still_unclear" })).status).toBe(404);
    const [question] = await getDb().select().from(questions).where(eq(questions.id, questionId));
    expect(question?.status).toBe("answered");
    expect(await getDb().select().from(doubts).where(eq(doubts.questionId, questionId))).toEqual([]);
  });

  it("answers 404 for a question ID that is not a UUID", async () => {
    actAs(await createUser("Aarav", "student"));

    expect((await rate("not-a-question", { outcome: "understood" })).status).toBe(404);
  });

  it("refuses an unknown outcome with 400", async () => {
    const student = await createUser("Aarav", "student");
    const { questionId } = await answeredQuestion(student);
    actAs(student);

    expect((await rate(questionId, { outcome: "meh" })).status).toBe(400);
  });

  it("marks an understood question resolved without adding a class doubt", async () => {
    const student = await createUser("Aarav", "student");
    const { questionId } = await answeredQuestion(student);
    actAs(student);

    const response = await rate(questionId, { outcome: "understood" });

    expect(response.status).toBe(200);
    expect(MyQuestionResponse.parse(await response.json()).question).toMatchObject({
      id: questionId,
      status: "resolved",
    });
    expect(await getDb().select().from(doubts).where(eq(doubts.questionId, questionId))).toEqual([]);
  });

  it("marks a still-unclear question unclear privately, without adding a class doubt", async () => {
    const student = await createUser("Aarav", "student");
    const { lineId, questionId } = await answeredQuestion(student);
    actAs(student);

    const response = await rate(questionId, { outcome: "still_unclear" });

    expect(response.status).toBe(200);
    expect(MyQuestionResponse.parse(await response.json()).question).toMatchObject({
      id: questionId,
      status: "unclear",
      citedLine: { id: lineId },
      sharedWithClass: false,
    });
    expect(await getDb().select().from(doubts).where(eq(doubts.questionId, questionId))).toEqual([]);
  });

  it("refuses a second rating with 409 and keeps the first", async () => {
    const student = await createUser("Aarav", "student");
    const { questionId } = await answeredQuestion(student);
    actAs(student);

    const first = await rate(questionId, { outcome: "still_unclear" });
    const second = await rate(questionId, { outcome: "understood" });

    expect(first.status).toBe(200);
    expect(second.status).toBe(409);
    expect(await second.json()).toMatchObject({ error: { code: "conflict" } });
    const [question] = await getDb().select().from(questions).where(eq(questions.id, questionId));
    expect(question?.status).toBe("unclear");
  });

  it("lets only one of two simultaneous still-unclear ratings through", async () => {
    const student = await createUser("Aarav", "student");
    const { questionId } = await answeredQuestion(student);
    actAs(student);

    const responses = await Promise.all([
      rate(questionId, { outcome: "still_unclear" }),
      rate(questionId, { outcome: "still_unclear" }),
    ]);

    expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
    const [question] = await getDb().select().from(questions).where(eq(questions.id, questionId));
    expect(question?.status).toBe("unclear");
  });

  it("refuses to rate a question that is already resolved with 409", async () => {
    const student = await createUser("Aarav", "student");
    const { questionId } = await answeredQuestion(student, "resolved");
    actAs(student);

    expect((await rate(questionId, { outcome: "still_unclear" })).status).toBe(409);
    expect(await getDb().select().from(doubts).where(eq(doubts.questionId, questionId))).toEqual([]);
  });

  it("refuses a student who has left the class with 404 and leaves the question unchanged", async () => {
    const student = await createUser("Aarav", "student");
    const { classId, questionId } = await answeredQuestion(student);
    await getDb()
      .delete(memberships)
      .where(and(eq(memberships.classId, classId), eq(memberships.userId, student.userId)));
    actAs(student);

    const response = await rate(questionId, { outcome: "understood" });

    expect(response.status).toBe(404);
    const [question] = await getDb().select().from(questions).where(eq(questions.id, questionId));
    expect(question?.status).toBe("answered");
  });

  it("lets a student who rejoined the class rate their question again", async () => {
    const student = await createUser("Aarav", "student");
    const { classId, questionId } = await answeredQuestion(student);
    await getDb()
      .delete(memberships)
      .where(and(eq(memberships.classId, classId), eq(memberships.userId, student.userId)));
    await getDb().insert(memberships).values({ classId, userId: student.userId });
    actAs(student);

    const response = await rate(questionId, { outcome: "understood" });

    expect(response.status).toBe(200);
    expect(MyQuestionResponse.parse(await response.json()).question).toMatchObject({ id: questionId, status: "resolved" });
  });

  it("hides a question about a lecture that is no longer shared with 404", async () => {
    const student = await createUser("Aarav", "student");
    const { lectureId, questionId } = await answeredQuestion(student);
    await getDb().update(lectures).set({ status: "draft" }).where(eq(lectures.id, lectureId));
    actAs(student);

    expect((await rate(questionId, { outcome: "understood" })).status).toBe(404);
  });
});
