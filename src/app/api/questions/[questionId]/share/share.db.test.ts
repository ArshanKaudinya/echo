import { and, eq, inArray } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { QuestionStatus } from "@/contracts/enums";
import type { SessionUser } from "@/contracts/session";
import { MyQuestionResponse } from "@/contracts/student";
import { getDb, getPool } from "@/db/client";
import { classes, doubts, lectures, memberships, questions, segments, transcriptLines, users } from "@/db/schema";
import { getSession } from "@/server/auth/session";
import { POST as shareWithClass } from "./route";

vi.mock("@/server/auth/session", () => ({ getSession: vi.fn(), endSession: vi.fn() }));

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testDatabaseUrl)("POST /api/questions/[questionId]/share against a real database", () => {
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

  async function createLine(lectureId: string, startMs: number, text: string) {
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
      .returning();
    const [line] = await getDb()
      .insert(transcriptLines)
      .values({ lectureId, segmentId: segment!.id, startMs, endMs: startMs + 5_000, text })
      .returning();
    return line!;
  }

  async function askedQuestion(
    asker: SessionUser,
    { status = "answered", cited = true }: { status?: QuestionStatus; cited?: boolean } = {},
  ) {
    const teacher = await createUser("Ms Verma", "teacher");
    const code = crypto.randomUUID().replaceAll("-", "").slice(0, 6).toUpperCase();
    const [klass] = await getDb().insert(classes).values({ name: "7-B", code, teacherId: teacher.userId }).returning();
    await getDb().insert(memberships).values({ classId: klass!.id, userId: asker.userId });
    const [lecture] = await getDb()
      .insert(lectures)
      .values({ classId: klass!.id, topic: "Nutrition in Plants", status: "published" })
      .returning();
    const pores = await createLine(lecture!.id, 40_000, "Leaves have tiny pores called stomata.");
    const gases = await createLine(lecture!.id, 45_000, "Air goes in and out through them.");
    const [question] = await getDb()
      .insert(questions)
      .values({
        classId: klass!.id,
        studentId: asker.userId,
        lectureId: lecture!.id,
        heardText: "",
        finalText: "explain this simply",
        answer: "Air moves through the pores.",
        contextLineId: gases.id,
        citedLineId: cited ? pores.id : null,
        status,
      })
      .returning();
    return {
      teacher,
      classId: klass!.id,
      lectureId: lecture!.id,
      contextLineId: gases.id,
      citedLineId: pores.id,
      questionId: question!.id,
    };
  }

  function actAs(user: SessionUser | null) {
    vi.mocked(getSession).mockResolvedValue(user);
  }

  function share(questionId: string, body: unknown) {
    return shareWithClass(new Request("http://echo.test", { method: "POST", body: JSON.stringify(body) }), {
      params: Promise.resolve({ questionId }),
    });
  }

  function doubtsFor(questionId: string) {
    return getDb().select().from(doubts).where(eq(doubts.questionId, questionId));
  }

  async function leaveClass(classId: string, student: SessionUser) {
    await getDb()
      .delete(memberships)
      .where(and(eq(memberships.classId, classId), eq(memberships.userId, student.userId)));
  }

  it("refuses a signed-out visitor with 401", async () => {
    const { questionId } = await askedQuestion(await createUser("Aarav", "student"));
    actAs(null);

    expect((await share(questionId, { text: "Why do leaves breathe?" })).status).toBe(401);
  });

  it("refuses a teacher with 403", async () => {
    const { teacher, questionId } = await askedQuestion(await createUser("Aarav", "student"));
    actAs(teacher);

    expect((await share(questionId, { text: "Why do leaves breathe?" })).status).toBe(403);
  });

  it("answers 404 for a question ID that is not a UUID", async () => {
    actAs(await createUser("Aarav", "student"));

    expect((await share("not-a-question", { text: "Why do leaves breathe?" })).status).toBe(404);
  });

  it("refuses empty wording with 400", async () => {
    const student = await createUser("Aarav", "student");
    const { questionId } = await askedQuestion(student);
    actAs(student);

    expect((await share(questionId, { text: "   " })).status).toBe(400);
    expect(await doubtsFor(questionId)).toEqual([]);
  });

  it("adds a class doubt with the edited wording and both lines, and reports the question as shared", async () => {
    const student = await createUser("Aarav", "student");
    const { classId, lectureId, contextLineId, citedLineId, questionId } = await askedQuestion(student);
    actAs(student);

    const response = await share(questionId, { text: "  How does air get into a leaf?  " });

    expect(response.status).toBe(200);
    expect(MyQuestionResponse.parse(await response.json()).question).toMatchObject({
      id: questionId,
      text: "explain this simply",
      status: "answered",
      sharedWithClass: true,
    });
    const created = await doubtsFor(questionId);
    expect(created).toHaveLength(1);
    expect(created[0]).toMatchObject({
      classId,
      lectureId,
      questionId,
      contextLineId,
      citedLineId,
      authorId: student.userId,
      text: "How does air get into a leaf?",
      clearedAt: null,
    });
  });

  it("shares a question the student marked still unclear", async () => {
    const student = await createUser("Aarav", "student");
    const { questionId } = await askedQuestion(student, { status: "unclear" });
    actAs(student);

    const response = await share(questionId, { text: "How does air get into a leaf?" });

    expect(response.status).toBe(200);
    expect(MyQuestionResponse.parse(await response.json()).question).toMatchObject({
      status: "unclear",
      sharedWithClass: true,
    });
  });

  it("shares a not-covered question with only the line it was asked from", async () => {
    const student = await createUser("Aarav", "student");
    const { contextLineId, questionId } = await askedQuestion(student, { cited: false });
    actAs(student);

    expect((await share(questionId, { text: "What is a black hole?" })).status).toBe(200);
    expect(await doubtsFor(questionId)).toMatchObject([{ contextLineId, citedLineId: null }]);
  });

  it("refuses a question the student already understood with 409", async () => {
    const student = await createUser("Aarav", "student");
    const { questionId } = await askedQuestion(student, { status: "resolved" });
    actAs(student);

    const response = await share(questionId, { text: "How does air get into a leaf?" });

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: { code: "conflict" } });
    expect(await doubtsFor(questionId)).toEqual([]);
  });

  it("refuses a second share with 409 and keeps the first wording", async () => {
    const student = await createUser("Aarav", "student");
    const { questionId } = await askedQuestion(student);
    actAs(student);

    const first = await share(questionId, { text: "How does air get into a leaf?" });
    const second = await share(questionId, { text: "Why do leaves breathe?" });

    expect(first.status).toBe(200);
    expect(second.status).toBe(409);
    expect(await doubtsFor(questionId)).toMatchObject([{ text: "How does air get into a leaf?" }]);
  });

  it("lets only one of two simultaneous shares through", async () => {
    const student = await createUser("Aarav", "student");
    const { questionId } = await askedQuestion(student);
    actAs(student);

    const responses = await Promise.all([
      share(questionId, { text: "How does air get into a leaf?" }),
      share(questionId, { text: "How does air get into a leaf?" }),
    ]);

    expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
    expect(await doubtsFor(questionId)).toHaveLength(1);
  });

  it("hides another student's question with 404", async () => {
    const { questionId } = await askedQuestion(await createUser("Aarav", "student"));
    actAs(await createUser("Diya", "student"));

    expect((await share(questionId, { text: "How does air get into a leaf?" })).status).toBe(404);
    expect(await doubtsFor(questionId)).toEqual([]);
  });

  it("refuses a student who has left the class with 404", async () => {
    const student = await createUser("Aarav", "student");
    const { classId, questionId } = await askedQuestion(student);
    await leaveClass(classId, student);
    actAs(student);

    expect((await share(questionId, { text: "How does air get into a leaf?" })).status).toBe(404);
    expect(await doubtsFor(questionId)).toEqual([]);
  });

  it("lets a student who rejoined the class share again", async () => {
    const student = await createUser("Aarav", "student");
    const { classId, questionId } = await askedQuestion(student);
    await leaveClass(classId, student);
    await getDb().insert(memberships).values({ classId, userId: student.userId });
    actAs(student);

    expect((await share(questionId, { text: "How does air get into a leaf?" })).status).toBe(200);
    expect(await doubtsFor(questionId)).toHaveLength(1);
  });

  it("hides a question about a lecture that is no longer shared with 404", async () => {
    const student = await createUser("Aarav", "student");
    const { lectureId, questionId } = await askedQuestion(student);
    await getDb().update(lectures).set({ status: "draft" }).where(eq(lectures.id, lectureId));
    actAs(student);

    expect((await share(questionId, { text: "How does air get into a leaf?" })).status).toBe(404);
    expect(await doubtsFor(questionId)).toEqual([]);
  });
});
