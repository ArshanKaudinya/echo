import "server-only";
import { and, eq, isNotNull, isNull } from "drizzle-orm";
import type { QuestionStatus } from "@/contracts/enums";
import type { MyQuestion, QuestionOutcomeRequest } from "@/contracts/student";
import { getDb } from "@/db/client";
import { doubts, questions } from "@/db/schema";
import { findMyQuestion } from "./my-questions";

type QuestionOutcome = QuestionOutcomeRequest["outcome"];

const STATUS_AFTER: Record<QuestionOutcome, QuestionStatus> = {
  understood: "resolved",
  still_unclear: "unclear",
};

export type QuestionOutcomeResult =
  | { kind: "recorded"; question: MyQuestion }
  | { kind: "not_found" }
  | { kind: "already_rated" };

/**
 * Moves the student's own answered question to its outcome. "Still unclear" adds it to the lecture's class doubts in
 * the same transaction. The status guard in the update lets exactly one of two concurrent requests through.
 */
export async function recordQuestionOutcome(
  questionId: string,
  studentId: string,
  outcome: QuestionOutcome,
): Promise<QuestionOutcomeResult> {
  const ownLectureQuestion = and(
    eq(questions.id, questionId),
    eq(questions.studentId, studentId),
    isNotNull(questions.lectureId),
    isNull(questions.parentQuestionId),
  );

  const recorded = await getDb().transaction(async (tx) => {
    const [question] = await tx
      .update(questions)
      .set({ status: STATUS_AFTER[outcome] })
      .where(and(ownLectureQuestion, eq(questions.status, "answered")))
      .returning({
        classId: questions.classId,
        lectureId: questions.lectureId,
        citedLineId: questions.citedLineId,
        finalText: questions.finalText,
      });
    if (!question) return false;

    if (outcome === "still_unclear") {
      await tx.insert(doubts).values({
        classId: question.classId,
        lectureId: question.lectureId!,
        questionId,
        citedLineId: question.citedLineId,
        authorId: studentId,
        text: question.finalText,
      });
    }
    return true;
  });

  if (!recorded) {
    const [existing] = await getDb().select({ id: questions.id }).from(questions).where(ownLectureQuestion).limit(1);
    return existing ? { kind: "already_rated" } : { kind: "not_found" };
  }

  const question = await findMyQuestion(questionId, studentId);
  if (!question) throw new Error(`Question ${questionId} disappeared after its outcome was recorded.`);
  return { kind: "recorded", question };
}
