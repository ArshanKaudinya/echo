import "server-only";
import type { MyQuestion } from "@/contracts/student";
import { getDb } from "@/db/client";
import { doubts, questions } from "@/db/schema";
import { findMyQuestion } from "./my-questions";
import { ownQuestionInJoinedClass } from "./own-question";

export type ShareQuestionResult =
  | { kind: "shared"; question: MyQuestion }
  | { kind: "not_found" }
  | { kind: "already_shared" }
  | { kind: "already_understood" };

type ShareRefusal = Exclude<ShareQuestionResult, { kind: "shared" }>;

/**
 * Adds the student's own question to its lecture's class doubts, worded as they edited it. The doubt keeps the lines the
 * question was asked from and answered from, so the teacher sees which moment it is about.
 */
export async function shareQuestion(questionId: string, studentId: string, text: string): Promise<ShareQuestionResult> {
  const refusal = await getDb().transaction(async (tx): Promise<ShareRefusal | null> => {
    const [question] = await tx
      .select({
        classId: questions.classId,
        lectureId: questions.lectureId,
        contextLineId: questions.contextLineId,
        citedLineId: questions.citedLineId,
        status: questions.status,
      })
      .from(questions)
      .where(ownQuestionInJoinedClass(questionId, studentId))
      .for("update");
    if (!question?.lectureId) return { kind: "not_found" };
    if (question.status === "resolved") return { kind: "already_understood" };

    const [doubt] = await tx
      .insert(doubts)
      .values({
        classId: question.classId,
        lectureId: question.lectureId,
        questionId,
        contextLineId: question.contextLineId,
        citedLineId: question.citedLineId,
        authorId: studentId,
        text,
      })
      .onConflictDoNothing({ target: doubts.questionId })
      .returning({ id: doubts.id });
    return doubt ? null : { kind: "already_shared" };
  });
  if (refusal) return refusal;

  const question = await findMyQuestion(questionId, studentId);
  if (!question) throw new Error(`Question ${questionId} disappeared after it was shared.`);
  return { kind: "shared", question };
}
