import "server-only";
import { and, eq } from "drizzle-orm";
import type { PracticeSelfAssessment, StudentPractice } from "@/contracts/student";
import { getDb, type Database } from "@/db/client";
import { practiceAttempts, practiceQuestions } from "@/db/schema";

type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
type QuestionRow = { revision: number; question: string; answer: string };
type AttemptRow = { response: string; selfAssessment: PracticeSelfAssessment | null };

/** The one place a student's practice is shaped: the teacher's answer goes out only once the student has tried. */
function toStudentPractice(question: QuestionRow, attempt: AttemptRow | null): StudentPractice {
  return {
    revision: question.revision,
    question: question.question,
    myAttempt: attempt ? { response: attempt.response, selfAssessment: attempt.selfAssessment } : null,
    answer: attempt ? question.answer : null,
  };
}

/** Null when the lecture has no practice question. The caller has checked that the student may see the lecture. */
export async function getStudentPractice(lectureId: string, studentId: string): Promise<StudentPractice | null> {
  const [row] = await getDb()
    .select({
      revision: practiceQuestions.revision,
      question: practiceQuestions.question,
      answer: practiceQuestions.answer,
      response: practiceAttempts.response,
      selfAssessment: practiceAttempts.selfAssessment,
    })
    .from(practiceQuestions)
    .leftJoin(
      practiceAttempts,
      and(
        eq(practiceAttempts.lectureId, practiceQuestions.lectureId),
        eq(practiceAttempts.revision, practiceQuestions.revision),
        eq(practiceAttempts.studentId, studentId),
      ),
    )
    .where(eq(practiceQuestions.lectureId, lectureId))
    .limit(1);
  if (!row) return null;
  return toStudentPractice(row, row.response === null ? null : { response: row.response, selfAssessment: row.selfAssessment });
}

/** Held until the transaction ends, so a teacher deleting the question at the same moment can't leave a try behind. */
async function holdQuestion(tx: Transaction, lectureId: string): Promise<QuestionRow | null> {
  const [question] = await tx
    .select({ revision: practiceQuestions.revision, question: practiceQuestions.question, answer: practiceQuestions.answer })
    .from(practiceQuestions)
    .where(eq(practiceQuestions.lectureId, lectureId))
    .for("share");
  return question ?? null;
}

export type PracticeAttemptOutcome =
  | { kind: "saved"; practice: StudentPractice }
  | { kind: "no_practice" }
  | { kind: "stale_revision" }
  | { kind: "no_attempt" };

/** Records the student's try, replacing an earlier one and clearing its rating. */
export async function recordPracticeAttempt(
  lectureId: string,
  studentId: string,
  revision: number,
  response: string,
): Promise<PracticeAttemptOutcome> {
  return getDb().transaction(async (tx) => {
    const question = await holdQuestion(tx, lectureId);
    if (!question) return { kind: "no_practice" };
    if (question.revision !== revision) return { kind: "stale_revision" };

    const [attempt] = await tx
      .insert(practiceAttempts)
      .values({ lectureId, studentId, revision, response })
      .onConflictDoUpdate({
        target: [practiceAttempts.lectureId, practiceAttempts.studentId, practiceAttempts.revision],
        set: { response, selfAssessment: null, createdAt: new Date() },
      })
      .returning({ response: practiceAttempts.response, selfAssessment: practiceAttempts.selfAssessment });
    if (!attempt) throw new Error(`Recording a practice try on lecture ${lectureId} returned no row.`);
    return { kind: "saved", practice: toStudentPractice(question, attempt) };
  });
}

/** Rates the student's latest try against the teacher's answer; rating again replaces the rating. */
export async function ratePracticeAttempt(
  lectureId: string,
  studentId: string,
  revision: number,
  selfAssessment: PracticeSelfAssessment,
): Promise<PracticeAttemptOutcome> {
  return getDb().transaction(async (tx) => {
    const question = await holdQuestion(tx, lectureId);
    if (!question) return { kind: "no_practice" };
    if (question.revision !== revision) return { kind: "stale_revision" };

    const [attempt] = await tx
      .update(practiceAttempts)
      .set({ selfAssessment })
      .where(
        and(
          eq(practiceAttempts.lectureId, lectureId),
          eq(practiceAttempts.studentId, studentId),
          eq(practiceAttempts.revision, revision),
        ),
      )
      .returning({ response: practiceAttempts.response, selfAssessment: practiceAttempts.selfAssessment });
    if (!attempt) return { kind: "no_attempt" };
    return { kind: "saved", practice: toStudentPractice(question, attempt) };
  });
}
