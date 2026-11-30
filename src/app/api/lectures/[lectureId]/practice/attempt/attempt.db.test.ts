import { and, eq, inArray } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LectureStatus } from "@/contracts/enums";
import type { SessionUser } from "@/contracts/session";
import { PracticeAttemptResponse } from "@/contracts/student";
import { getDb, getPool } from "@/db/client";
import { classes, lectures, memberships, practiceAttempts, practiceQuestions, users } from "@/db/schema";
import { getSession } from "@/server/auth/session";
import { POST as postAttempt } from "./route";

vi.mock("@/server/auth/session", () => ({ getSession: vi.fn() }));

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testDatabaseUrl)("POST /api/lectures/[lectureId]/practice/attempt against a real database", () => {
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

  async function joinedStudent(classId: string, name: string) {
    const student = await createUser(name, "student");
    await getDb().insert(memberships).values({ classId, userId: student.userId });
    return student;
  }

  async function setPractice(lectureId: string, question: string, answer: string) {
    await getDb().insert(practiceQuestions).values({ lectureId, question, answer });
  }

  function post(lectureId: string, body: unknown) {
    return postAttempt(new Request("http://echo.test", { method: "POST", body: JSON.stringify(body) }), {
      params: Promise.resolve({ lectureId }),
    });
  }

  async function storedAttempts(lectureId: string) {
    return getDb()
      .select({ studentId: practiceAttempts.studentId, response: practiceAttempts.response, selfAssessment: practiceAttempts.selfAssessment })
      .from(practiceAttempts)
      .where(eq(practiceAttempts.lectureId, lectureId));
  }

  it("records a try and only then returns the teacher's answer", async () => {
    const teacher = await createUser("Ms Rao", "teacher");
    const { classId, lectureId } = await lectureOf(teacher, "published");
    await setPractice(lectureId, "Does adding pressure shift N2O4 ⇌ 2NO2?", "Left: fewer moles of gas.");
    const asha = await joinedStudent(classId, "Asha");
    actAs(asha);

    const response = await post(lectureId, { revision: 1, response: "  It shifts left  " });

    expect(response.status).toBe(200);
    expect(PracticeAttemptResponse.parse(await response.json())).toEqual({
      practice: {
        revision: 1,
        question: "Does adding pressure shift N2O4 ⇌ 2NO2?",
        myAttempt: { response: "It shifts left", selfAssessment: null },
        answer: "Left: fewer moles of gas.",
      },
    });
    expect(await storedAttempts(lectureId)).toEqual([
      { studentId: asha.userId, response: "It shifts left", selfAssessment: null },
    ]);
  });

  it("rates the try, and a new try replaces the old one and clears its rating", async () => {
    const teacher = await createUser("Ms Rao", "teacher");
    const { classId, lectureId } = await lectureOf(teacher, "published");
    await setPractice(lectureId, "Does adding pressure shift N2O4 ⇌ 2NO2?", "Left: fewer moles of gas.");
    const asha = await joinedStudent(classId, "Asha");
    actAs(asha);
    await post(lectureId, { revision: 1, response: "It shifts right" });

    const rated = await post(lectureId, { revision: 1, selfAssessment: "not_yet" });

    expect(rated.status).toBe(200);
    expect(PracticeAttemptResponse.parse(await rated.json()).practice.myAttempt).toEqual({
      response: "It shifts right",
      selfAssessment: "not_yet",
    });

    const retried = await post(lectureId, { revision: 1, response: "It shifts left" });

    expect(PracticeAttemptResponse.parse(await retried.json()).practice).toEqual({
      revision: 1,
      question: "Does adding pressure shift N2O4 ⇌ 2NO2?",
      myAttempt: { response: "It shifts left", selfAssessment: null },
      answer: "Left: fewer moles of gas.",
    });
    expect(await storedAttempts(lectureId)).toEqual([
      { studentId: asha.userId, response: "It shifts left", selfAssessment: null },
    ]);
  });

  it("keeps each student's try separate", async () => {
    const teacher = await createUser("Ms Rao", "teacher");
    const { classId, lectureId } = await lectureOf(teacher, "published");
    await setPractice(lectureId, "Does adding pressure shift N2O4 ⇌ 2NO2?", "Left: fewer moles of gas.");
    const asha = await joinedStudent(classId, "Asha");
    const ravi = await joinedStudent(classId, "Ravi");
    actAs(asha);
    await post(lectureId, { revision: 1, response: "Left" });
    actAs(ravi);

    await post(lectureId, { revision: 1, response: "Right" });

    const attempts = await getDb()
      .select({ response: practiceAttempts.response })
      .from(practiceAttempts)
      .where(and(eq(practiceAttempts.lectureId, lectureId), eq(practiceAttempts.studentId, asha.userId)));
    expect(attempts).toEqual([{ response: "Left" }]);
  });

  it("refuses a rating before any try with 409", async () => {
    const teacher = await createUser("Ms Rao", "teacher");
    const { classId, lectureId } = await lectureOf(teacher, "published");
    await setPractice(lectureId, "Does adding pressure shift N2O4 ⇌ 2NO2?", "Left: fewer moles of gas.");
    actAs(await joinedStudent(classId, "Asha"));

    const response = await post(lectureId, { revision: 1, selfAssessment: "got_it" });

    expect(response.status).toBe(409);
    expect(JSON.stringify(await response.json())).not.toContain("fewer moles");
    expect(await storedAttempts(lectureId)).toEqual([]);
  });

  it("refuses a try at a revision the teacher has replaced with 409", async () => {
    const teacher = await createUser("Ms Rao", "teacher");
    const { classId, lectureId } = await lectureOf(teacher, "published");
    await setPractice(lectureId, "Does adding pressure shift N2O4 ⇌ 2NO2?", "Left: fewer moles of gas.");
    actAs(await joinedStudent(classId, "Asha"));

    const response = await post(lectureId, { revision: 2, response: "It shifts left" });

    expect(response.status).toBe(409);
    expect(JSON.stringify(await response.json())).not.toContain("fewer moles");
    expect(await storedAttempts(lectureId)).toEqual([]);
  });

  it("refuses a try and a rating at the revision the teacher just replaced with 409, and keeps the old try", async () => {
    const teacher = await createUser("Ms Rao", "teacher");
    const { classId, lectureId } = await lectureOf(teacher, "published");
    await setPractice(lectureId, "Does adding pressure shift N2O4 ⇌ 2NO2?", "Left: fewer moles of gas.");
    const asha = await joinedStudent(classId, "Asha");
    actAs(asha);
    await post(lectureId, { revision: 1, response: "It shifts left" });
    await getDb()
      .update(practiceQuestions)
      .set({ question: "Does a catalyst shift it?", answer: "No: both directions speed up.", revision: 2 })
      .where(eq(practiceQuestions.lectureId, lectureId));

    const rated = await post(lectureId, { revision: 1, selfAssessment: "got_it" });
    const retried = await post(lectureId, { revision: 1, response: "It shifts right" });

    expect([rated.status, retried.status]).toEqual([409, 409]);
    for (const response of [rated, retried]) {
      expect(JSON.stringify(await response.json())).not.toContain("both directions");
    }
    expect(await storedAttempts(lectureId)).toEqual([
      { studentId: asha.userId, response: "It shifts left", selfAssessment: null },
    ]);
  });

  it("answers 404 when the lecture has no practice question", async () => {
    const teacher = await createUser("Ms Rao", "teacher");
    const { classId, lectureId } = await lectureOf(teacher, "published");
    actAs(await joinedStudent(classId, "Asha"));

    expect((await post(lectureId, { revision: 1, response: "Left" })).status).toBe(404);
    expect((await post(lectureId, { revision: 1, selfAssessment: "got_it" })).status).toBe(404);
    expect(await storedAttempts(lectureId)).toEqual([]);
  });

  it("answers 404 to a student who hasn't joined the class, and stores nothing", async () => {
    const teacher = await createUser("Ms Rao", "teacher");
    const { lectureId } = await lectureOf(teacher, "published");
    await setPractice(lectureId, "Does adding pressure shift N2O4 ⇌ 2NO2?", "Left: fewer moles of gas.");
    actAs(await createUser("Outsider", "student"));

    const response = await post(lectureId, { revision: 1, response: "Left" });

    expect(response.status).toBe(404);
    expect(JSON.stringify(await response.json())).not.toContain("fewer moles");
    expect(await storedAttempts(lectureId)).toEqual([]);
  });

  it("answers 404 on a lecture that isn't shared yet", async () => {
    const teacher = await createUser("Ms Rao", "teacher");
    const { classId, lectureId } = await lectureOf(teacher, "draft");
    await setPractice(lectureId, "Does adding pressure shift N2O4 ⇌ 2NO2?", "Left: fewer moles of gas.");
    actAs(await joinedStudent(classId, "Asha"));

    expect((await post(lectureId, { revision: 1, response: "Left" })).status).toBe(404);
    expect(await storedAttempts(lectureId)).toEqual([]);
  });

  it("refuses a teacher with 403, an empty answer with 400, and answers 401 signed out and 404 for a bad id", async () => {
    const teacher = await createUser("Ms Rao", "teacher");
    const { classId, lectureId } = await lectureOf(teacher, "published");
    await setPractice(lectureId, "Does adding pressure shift N2O4 ⇌ 2NO2?", "Left: fewer moles of gas.");

    actAs(teacher);
    expect((await post(lectureId, { revision: 1, response: "Left" })).status).toBe(403);

    actAs(await joinedStudent(classId, "Asha"));
    expect((await post(lectureId, { revision: 1, response: "   " })).status).toBe(400);
    expect((await post(lectureId, { revision: 1, selfAssessment: "maybe" })).status).toBe(400);
    expect((await post("not-an-id", { revision: 1, response: "Left" })).status).toBe(404);

    vi.mocked(getSession).mockResolvedValue(null);
    expect((await post(lectureId, { revision: 1, response: "Left" })).status).toBe(401);
  });
});
