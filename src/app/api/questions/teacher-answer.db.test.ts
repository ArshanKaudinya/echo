import { eq, inArray } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CorrectAnswerResponse } from "@/contracts/questions";
import type { SessionUser } from "@/contracts/session";
import { getDb, getPool } from "@/db/client";
import { classes, memberships, questions, users } from "@/db/schema";
import { getSession } from "@/server/auth/session";
import { PUT as saveTeacherAnswer } from "./[questionId]/teacher-answer/route";

vi.mock("@/server/auth/session", () => ({ getSession: vi.fn() }));

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testDatabaseUrl)("teacher answer API against a real database", () => {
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

  async function createUser(name: string, role: SessionUser["role"]): Promise<SessionUser> {
    const [row] = await getDb().insert(users).values({ name, role }).returning();
    if (!row) throw new Error("user insert returned nothing");
    createdUserIds.push(row.id);
    return { userId: row.id, name, role };
  }

  function actAs(user: SessionUser) {
    vi.mocked(getSession).mockResolvedValue(user);
  }

  async function createClassWithStudent(teacher: SessionUser, student: SessionUser): Promise<string> {
    const code = crypto.randomUUID().replaceAll("-", "").slice(0, 6).toUpperCase();
    const [row] = await getDb().insert(classes).values({ name: "Chemistry", code, teacherId: teacher.userId }).returning();
    if (!row) throw new Error("class insert returned nothing");
    await getDb().insert(memberships).values({ classId: row.id, userId: student.userId });
    return row.id;
  }

  async function ask(classId: string, student: SessionUser, finalText: string, parentQuestionId: string | null = null) {
    const [row] = await getDb()
      .insert(questions)
      .values({
        classId,
        studentId: student.userId,
        parentQuestionId,
        followUpKind: parentQuestionId ? "simpler" : null,
        heardText: finalText,
        finalText,
        answer: "A catalyst shifts the equilibrium.",
      })
      .returning({ id: questions.id });
    if (!row) throw new Error("question insert returned nothing");
    return row.id;
  }

  function correct(questionId: string, teacherAnswer: string) {
    return saveTeacherAnswer(
      new Request("http://echo.test", { method: "PUT", body: JSON.stringify({ teacherAnswer }) }),
      { params: Promise.resolve({ questionId }) },
    );
  }

  it("saves the class teacher's answer with the time it was corrected", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const riya = await createUser("Riya", "student");
    const classId = await createClassWithStudent(teacher, riya);
    const questionId = await ask(classId, riya, "Does a catalyst shift equilibrium?");
    actAs(teacher);

    const response = await correct(questionId, "  No. A catalyst speeds up both directions equally.  ");
    const [stored] = await getDb().select().from(questions).where(eq(questions.id, questionId));

    expect(response.status).toBe(200);
    expect(CorrectAnswerResponse.parse(await response.json())).toEqual({
      question: {
        id: questionId,
        finalText: "Does a catalyst shift equilibrium?",
        answer: "A catalyst shifts the equilibrium.",
        notCovered: false,
        teacherAnswer: "No. A catalyst speeds up both directions equally.",
        references: [],
        createdAt: expect.any(String),
      },
    });
    expect(stored?.teacherCorrectedAt).toBeInstanceOf(Date);
  });

  it("refuses an answer from another class's teacher, and from a student", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const riya = await createUser("Riya", "student");
    const classId = await createClassWithStudent(teacher, riya);
    const questionId = await ask(classId, riya, "Does a catalyst shift equilibrium?");

    actAs(await createUser("Mr Rao", "teacher"));
    const byOtherTeacher = await correct(questionId, "Yes.");
    actAs(riya);
    const byStudent = await correct(questionId, "Yes.");
    const [stored] = await getDb().select().from(questions).where(eq(questions.id, questionId));

    expect(byOtherTeacher.status).toBe(404);
    expect(byStudent.status).toBe(403);
    expect(stored).toMatchObject({ teacherAnswer: null, teacherCorrectedAt: null });
  });

  it("refuses to correct a follow-up, since similar questions are matched against new questions", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const riya = await createUser("Riya", "student");
    const classId = await createClassWithStudent(teacher, riya);
    const rootId = await ask(classId, riya, "Does a catalyst shift equilibrium?");
    const followUpId = await ask(classId, riya, "Explain it more simply", rootId);
    actAs(teacher);

    const response = await correct(followUpId, "No.");

    expect(response.status).toBe(404);
  });

  it("refuses an empty answer", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const riya = await createUser("Riya", "student");
    const classId = await createClassWithStudent(teacher, riya);
    const questionId = await ask(classId, riya, "Does a catalyst shift equilibrium?");
    actAs(teacher);

    const response = await correct(questionId, "   ");

    expect(response.status).toBe(400);
  });

  it("keeps a teacher answer and its correction time together in the database", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const riya = await createUser("Riya", "student");
    const classId = await createClassWithStudent(teacher, riya);
    const questionId = await ask(classId, riya, "Does a catalyst shift equilibrium?");

    const answerWithoutTime = getDb().update(questions).set({ teacherAnswer: "No." }).where(eq(questions.id, questionId));
    const timeWithoutAnswer = getDb()
      .update(questions)
      .set({ teacherCorrectedAt: new Date() })
      .where(eq(questions.id, questionId));

    await expect(answerWithoutTime).rejects.toMatchObject({ cause: { constraint: "questions_teacher_correction_pair" } });
    await expect(timeWithoutAnswer).rejects.toMatchObject({ cause: { constraint: "questions_teacher_correction_pair" } });
  });
});
