import "server-only";
import { and, eq } from "drizzle-orm";
import type { QuestionStatus } from "@/contracts/enums";
import type { MyQuestion, QuestionOutcomeRequest } from "@/contracts/student";
import { getDb } from "@/db/client";
import { questions } from "@/db/schema";
import { findMyQuestion } from "./my-questions";
import { ownQuestionInJoinedClass } from "./own-question";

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
 * Private feedback on the student's own answered question: it only moves the status and shares nothing with the class.
 * The status guard in the update lets exactly one of two concurrent requests through.
 */
export async function recordQuestionOutcome(
  questionId: string,
  studentId: string,
  outcome: QuestionOutcome,
): Promise<QuestionOutcomeResult> {
  const ownQuestion = ownQuestionInJoinedClass(questionId, studentId);
  const [updated] = await getDb()
    .update(questions)
    .set({ status: STATUS_AFTER[outcome] })
    .where(and(ownQuestion, eq(questions.status, "answered")))
    .returning({ id: questions.id });

  if (!updated) {
    const [existing] = await getDb().select({ id: questions.id }).from(questions).where(ownQuestion).limit(1);
    return existing ? { kind: "already_rated" } : { kind: "not_found" };
  }

  const question = await findMyQuestion(questionId, studentId);
  if (!question) throw new Error(`Question ${questionId} disappeared after its outcome was recorded.`);
  return { kind: "recorded", question };
}
