import "server-only";
import { and, eq, inArray, isNull } from "drizzle-orm";
import type { ReviewedQuestion } from "@/contracts/questions";
import { getDb } from "@/db/client";
import { classes, questions } from "@/db/schema";
import { findReviewedQuestion } from "./reviewed-questions";

/**
 * Saves the teacher's answer to a new question in a class they teach; Echo uses it for similar questions later.
 * Follow-ups are refused because similar questions are matched against new questions only. Null when refused.
 */
export async function correctAnswer(
  questionId: string,
  teacherId: string,
  teacherAnswer: string,
): Promise<ReviewedQuestion | null> {
  const taughtClasses = getDb().select({ id: classes.id }).from(classes).where(eq(classes.teacherId, teacherId));
  const [corrected] = await getDb()
    .update(questions)
    .set({ teacherAnswer, teacherCorrectedAt: new Date() })
    .where(and(eq(questions.id, questionId), isNull(questions.parentQuestionId), inArray(questions.classId, taughtClasses)))
    .returning({ id: questions.id });
  return corrected ? findReviewedQuestion(corrected.id) : null;
}
