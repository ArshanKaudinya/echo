import "server-only";
import { eq, sql } from "drizzle-orm";
import type { PracticeSelfAssessment } from "@/contracts/enums";
import type { PracticeQuestion, TeacherPracticeSummary } from "@/contracts/teacher";
import { getDb } from "@/db/client";
import { practiceAttempts, practiceQuestions } from "@/db/schema";

/** The caller has checked that the viewer teaches the lecture's class. Editing keeps the students' tries. */
export async function savePracticeQuestion(lectureId: string, practice: PracticeQuestion): Promise<PracticeQuestion> {
  const [row] = await getDb()
    .insert(practiceQuestions)
    .values({ lectureId, question: practice.question, answer: practice.answer })
    .onConflictDoUpdate({
      target: practiceQuestions.lectureId,
      set: { question: practice.question, answer: practice.answer, updatedAt: new Date() },
    })
    .returning({ question: practiceQuestions.question, answer: practiceQuestions.answer });
  if (!row) throw new Error(`Saving the practice question of lecture ${lectureId} returned no row.`);
  return row;
}

/**
 * Deletes the question with every try at it, so a later question starts with none. Deleting nothing is fine.
 * The question row goes first: that waits out any try holding it, so the tries deleted next include that one.
 */
export async function deletePracticeQuestion(lectureId: string): Promise<void> {
  await getDb().transaction(async (tx) => {
    await tx.delete(practiceQuestions).where(eq(practiceQuestions.lectureId, lectureId));
    await tx.delete(practiceAttempts).where(eq(practiceAttempts.lectureId, lectureId));
  });
}

function countRated(selfAssessment: PracticeSelfAssessment) {
  return sql<number>`count(*) filter (where ${practiceAttempts.selfAssessment} = ${selfAssessment})::int`;
}

/** Counts only, never who. The caller has checked that the viewer teaches the lecture's class. */
export async function getTeacherPracticeSummary(lectureId: string): Promise<TeacherPracticeSummary> {
  const [[practice], [counts]] = await Promise.all([
    getDb()
      .select({ question: practiceQuestions.question, answer: practiceQuestions.answer })
      .from(practiceQuestions)
      .where(eq(practiceQuestions.lectureId, lectureId)),
    getDb()
      .select({
        triedCount: sql<number>`count(*)::int`,
        gotItCount: countRated("got_it"),
        partlyCount: countRated("partly"),
        notYetCount: countRated("not_yet"),
      })
      .from(practiceAttempts)
      .where(eq(practiceAttempts.lectureId, lectureId)),
  ]);
  if (!counts) throw new Error(`Counting practice tries of lecture ${lectureId} returned no row.`);
  return { practice: practice ?? null, ...counts };
}
