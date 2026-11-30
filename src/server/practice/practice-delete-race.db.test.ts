import { eq, inArray } from "drizzle-orm";
import pg from "pg";
import { afterAll, describe, expect, it, vi } from "vitest";
import { getDb, getPool } from "@/db/client";
import { classes, lectures, memberships, practiceAttempts, practiceQuestions, users } from "@/db/schema";
import { getStudentPractice } from "./practice-attempts";
import { deletePracticeQuestion, savePracticeQuestion } from "./practice-questions";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testDatabaseUrl)("deleting a practice question while a student is trying it", () => {
  const createdUsers: string[] = [];

  afterAll(async () => {
    if (createdUsers.length > 0) await getDb().delete(users).where(inArray(users.id, createdUsers));
    await getPool().end();
  });

  it("removes the try that committed during the delete, so the next question's answer stays hidden", async () => {
    vi.stubEnv("DATABASE_URL", testDatabaseUrl!);
    const [teacher] = await getDb().insert(users).values({ name: "Ms Verma", role: "teacher" }).returning({ id: users.id });
    const [student] = await getDb().insert(users).values({ name: "Aarav", role: "student" }).returning({ id: users.id });
    createdUsers.push(teacher!.id, student!.id);
    const code = crypto.randomUUID().replaceAll("-", "").slice(0, 6).toUpperCase();
    const [classRow] = await getDb()
      .insert(classes)
      .values({ name: "Class 7-B", code, teacherId: teacher!.id })
      .returning({ id: classes.id });
    const [lecture] = await getDb()
      .insert(lectures)
      .values({ classId: classRow!.id, topic: "Equilibrium", status: "published", publishedAt: new Date() })
      .returning({ id: lectures.id });
    await getDb().insert(memberships).values({ classId: classRow!.id, userId: student!.id });
    await getDb().insert(practiceQuestions).values({ lectureId: lecture!.id, question: "Q1", answer: "A1" });

    const studentConnection = new pg.Client({ connectionString: testDatabaseUrl });
    await studentConnection.connect();
    await studentConnection.query("begin");
    await studentConnection.query("select question from practice_questions where lecture_id = $1 for share", [lecture!.id]);
    const deleting = deletePracticeQuestion(lecture!.id);
    await new Promise((resolve) => setTimeout(resolve, 300));
    await studentConnection.query(
      "insert into practice_attempts (lecture_id, student_id, revision, response) values ($1, $2, 1, 'my try')",
      [lecture!.id, student!.id],
    );
    await studentConnection.query("commit");
    await deleting;
    await studentConnection.end();

    const triesLeft = await getDb().select().from(practiceAttempts).where(eq(practiceAttempts.lectureId, lecture!.id));
    await savePracticeQuestion(lecture!.id, { question: "Q2", answer: "A2", change: "new_question" });

    expect(triesLeft).toEqual([]);
    expect(await getStudentPractice(lecture!.id, student!.id)).toMatchObject({ myAttempt: null, answer: null });
  });
});
