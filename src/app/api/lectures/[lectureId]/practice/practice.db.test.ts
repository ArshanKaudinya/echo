import { eq, inArray } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LectureStatus } from "@/contracts/enums";
import type { SessionUser } from "@/contracts/session";
import { PracticePutResponse } from "@/contracts/teacher";
import { getDb, getPool } from "@/db/client";
import { classes, lectures, memberships, practiceAttempts, practiceQuestions, users } from "@/db/schema";
import { getSession } from "@/server/auth/session";
import { getStudentPractice, ratePracticeAttempt, recordPracticeAttempt } from "@/server/practice/practice-attempts";
import { getTeacherPracticeSummary } from "@/server/practice/practice-questions";
import { DELETE as deletePractice, PUT as putPractice } from "./route";

vi.mock("@/server/auth/session", () => ({ getSession: vi.fn() }));

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testDatabaseUrl)("PUT and DELETE /api/lectures/[lectureId]/practice against a real database", () => {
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

  async function lectureOf(teacher: SessionUser, status: LectureStatus) {
    const code = crypto.randomUUID().replaceAll("-", "").slice(0, 6).toUpperCase();
    const [classRow] = await getDb()
      .insert(classes)
      .values({ name: "Chemistry", code, teacherId: teacher.userId })
      .returning({ id: classes.id });
    const [lecture] = await getDb()
      .insert(lectures)
      .values({ classId: classRow!.id, topic: "Equilibrium", status, publishedAt: status === "published" ? new Date() : null })
      .returning({ id: lectures.id });
    return { classId: classRow!.id, lectureId: lecture!.id };
  }

  function practiceParams(lectureId: string) {
    return { params: Promise.resolve({ lectureId }) };
  }

  function put(lectureId: string, body: unknown) {
    return putPractice(new Request("http://echo.test", { method: "PUT", body: JSON.stringify(body) }), practiceParams(lectureId));
  }

  function del(lectureId: string) {
    return deletePractice(new Request("http://echo.test", { method: "DELETE" }), practiceParams(lectureId));
  }

  async function storedPractice(lectureId: string) {
    return getDb()
      .select({ question: practiceQuestions.question, answer: practiceQuestions.answer })
      .from(practiceQuestions)
      .where(eq(practiceQuestions.lectureId, lectureId));
  }

  async function attemptCount(lectureId: string) {
    const rows = await getDb().select().from(practiceAttempts).where(eq(practiceAttempts.lectureId, lectureId));
    return rows.length;
  }

  it("creates the question on a draft, then edits it in place, keeping students' tries", async () => {
    const teacher = await createUser("Ms Rao", "teacher");
    const { classId, lectureId } = await lectureOf(teacher, "draft");
    actAs(teacher);

    const created = await put(lectureId, {
      question: " Does pressure shift N2O4 ⇌ 2NO2? ",
      answer: "Left.",
      change: "wording",
    });

    expect(created.status).toBe(200);
    expect(PracticePutResponse.parse(await created.json())).toEqual({
      practice: { question: "Does pressure shift N2O4 ⇌ 2NO2?", answer: "Left." },
      revision: 1,
    });

    const student = await createUser("Asha", "student");
    await getDb().insert(memberships).values({ classId, userId: student.userId });
    await getDb().insert(practiceAttempts).values({ lectureId, revision: 1, studentId: student.userId, response: "Right" });

    const edited = await put(lectureId, {
      question: "Does adding pressure shift N2O4 ⇌ 2NO2?",
      answer: "Left: fewer moles.",
      change: "wording",
    });

    expect(PracticePutResponse.parse(await edited.json()).practice.answer).toBe("Left: fewer moles.");
    expect(await storedPractice(lectureId)).toEqual([
      { question: "Does adding pressure shift N2O4 ⇌ 2NO2?", answer: "Left: fewer moles." },
    ]);
    expect(await attemptCount(lectureId)).toBe(1);
  });

  it("fixing the wording keeps the revision, the students' tries and the teacher's counts", async () => {
    const teacher = await createUser("Ms Rao", "teacher");
    const { classId, lectureId } = await lectureOf(teacher, "published");
    actAs(teacher);
    await put(lectureId, { question: "Does presure shift N2O4 ⇌ 2NO2?", answer: "Left.", change: "wording" });
    const asha = await createUser("Asha", "student");
    await getDb().insert(memberships).values({ classId, userId: asha.userId });
    await recordPracticeAttempt(lectureId, asha.userId, 1, "It shifts left");
    await ratePracticeAttempt(lectureId, asha.userId, 1, "got_it");

    const edited = await put(lectureId, {
      question: "Does pressure shift N2O4 ⇌ 2NO2?",
      answer: "Left: fewer moles of gas.",
      change: "wording",
    });

    expect(PracticePutResponse.parse(await edited.json()).revision).toBe(1);
    expect(await getStudentPractice(lectureId, asha.userId)).toEqual({
      revision: 1,
      question: "Does pressure shift N2O4 ⇌ 2NO2?",
      myAttempt: { response: "It shifts left", selfAssessment: "got_it" },
      answer: "Left: fewer moles of gas.",
    });
    expect(await getTeacherPracticeSummary(lectureId)).toMatchObject({
      revision: 1,
      triedCount: 1,
      gotItCount: 1,
    });
  });

  it("a new question moves to the next revision: its answer waits for a new try and the counts restart", async () => {
    const teacher = await createUser("Ms Rao", "teacher");
    const { classId, lectureId } = await lectureOf(teacher, "published");
    actAs(teacher);
    await put(lectureId, { question: "Does pressure shift N2O4 ⇌ 2NO2?", answer: "Left.", change: "wording" });
    const asha = await createUser("Asha", "student");
    await getDb().insert(memberships).values({ classId, userId: asha.userId });
    await recordPracticeAttempt(lectureId, asha.userId, 1, "It shifts left");
    await ratePracticeAttempt(lectureId, asha.userId, 1, "got_it");

    const replaced = await put(lectureId, {
      question: "Does a catalyst shift the equilibrium?",
      answer: "No: it speeds up both directions equally.",
      change: "new_question",
    });

    expect(PracticePutResponse.parse(await replaced.json()).revision).toBe(2);
    expect(await attemptCount(lectureId)).toBe(1);
    expect(await getStudentPractice(lectureId, asha.userId)).toEqual({
      revision: 2,
      question: "Does a catalyst shift the equilibrium?",
      myAttempt: null,
      answer: null,
    });
    expect(await getTeacherPracticeSummary(lectureId)).toEqual({
      practice: { question: "Does a catalyst shift the equilibrium?", answer: "No: it speeds up both directions equally." },
      revision: 2,
      triedCount: 0,
      gotItCount: 0,
      partlyCount: 0,
      notYetCount: 0,
    });

    await recordPracticeAttempt(lectureId, asha.userId, 2, "No");

    expect(await getStudentPractice(lectureId, asha.userId)).toMatchObject({
      myAttempt: { response: "No", selfAssessment: null },
      answer: "No: it speeds up both directions equally.",
    });
    expect(await getTeacherPracticeSummary(lectureId)).toMatchObject({ triedCount: 1, gotItCount: 0 });
  });

  it("creates a question at revision 1 whichever change is sent", async () => {
    const teacher = await createUser("Ms Rao", "teacher");
    const { lectureId } = await lectureOf(teacher, "draft");
    actAs(teacher);

    const created = await put(lectureId, { question: "Does pressure shift it?", answer: "Left.", change: "new_question" });

    expect(PracticePutResponse.parse(await created.json()).revision).toBe(1);
  });

  it("deletes the question with every try at it, and deleting again is still 204", async () => {
    const teacher = await createUser("Ms Rao", "teacher");
    const { classId, lectureId } = await lectureOf(teacher, "published");
    await getDb().insert(practiceQuestions).values({ lectureId, question: "Does pressure shift it?", answer: "Left." });
    const student = await createUser("Asha", "student");
    await getDb().insert(memberships).values({ classId, userId: student.userId });
    await getDb().insert(practiceAttempts).values({ lectureId, revision: 1, studentId: student.userId, response: "Right" });
    actAs(teacher);

    const deleted = await del(lectureId);

    expect(deleted.status).toBe(204);
    expect(await storedPractice(lectureId)).toEqual([]);
    expect(await attemptCount(lectureId)).toBe(0);
    expect((await del(lectureId)).status).toBe(204);
  });

  it("answers 404 to a teacher of another class and leaves the question alone", async () => {
    const owner = await createUser("Ms Rao", "teacher");
    const stranger = await createUser("Mr Das", "teacher");
    const { lectureId } = await lectureOf(owner, "published");
    await getDb().insert(practiceQuestions).values({ lectureId, question: "Does pressure shift it?", answer: "Left." });
    actAs(stranger);

    expect((await put(lectureId, { question: "Replaced?", answer: "Yes.", change: "wording" })).status).toBe(404);
    expect((await del(lectureId)).status).toBe(404);
    expect(await storedPractice(lectureId)).toEqual([{ question: "Does pressure shift it?", answer: "Left." }]);
  });

  it("refuses a student, even a member, with 403", async () => {
    const teacher = await createUser("Ms Rao", "teacher");
    const { classId, lectureId } = await lectureOf(teacher, "published");
    await getDb().insert(practiceQuestions).values({ lectureId, question: "Does pressure shift it?", answer: "Left." });
    const student = await createUser("Asha", "student");
    await getDb().insert(memberships).values({ classId, userId: student.userId });
    actAs(student);

    expect((await put(lectureId, { question: "Replaced?", answer: "Yes.", change: "wording" })).status).toBe(403);
    expect((await del(lectureId)).status).toBe(403);
    expect(await storedPractice(lectureId)).toEqual([{ question: "Does pressure shift it?", answer: "Left." }]);
  });

  it("answers 400 without an answer, 404 for a missing lecture or bad id, and 401 signed out", async () => {
    const teacher = await createUser("Ms Rao", "teacher");
    const { lectureId } = await lectureOf(teacher, "draft");
    actAs(teacher);

    const valid = { question: "Does pressure shift it?", answer: "Left.", change: "wording" };
    expect((await put(lectureId, { ...valid, answer: "  " })).status).toBe(400);
    expect((await put(crypto.randomUUID(), valid)).status).toBe(404);
    expect((await put("not-an-id", valid)).status).toBe(404);
    expect((await del(crypto.randomUUID())).status).toBe(404);
    expect(await storedPractice(lectureId)).toEqual([]);

    vi.mocked(getSession).mockResolvedValue(null);
    expect((await del(lectureId)).status).toBe(401);
  });
});
