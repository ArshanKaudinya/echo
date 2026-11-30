import "server-only";
import { and, eq, sql } from "drizzle-orm";
import type { PracticeSelfAssessment } from "@/contracts/enums";
import type { PracticePutRequest, PracticePutResponse, TeacherPracticeSummary } from "@/contracts/teacher";
import { getDb } from "@/db/client";
import { practiceAttempts, practiceQuestions } from "@/db/schema";

/**
 * Creates the question at revision 1, or edits it: "wording" keeps the revision and its tries, "new_question" moves to
 * the next revision, whose answer each student sees only after trying it. The caller has checked that the viewer
 * teaches the lecture's class.
 */
export async function savePracticeQuestion(
  lectureId: string,
  { question, answer, change }: PracticePutRequest,
): Promise<PracticePutResponse> {
  const [row] = await getDb()
    .insert(practiceQuestions)
    .values({ lectureId, question, answer })
    .onConflictDoUpdate({
      target: practiceQuestions.lectureId,
      set: {
        question,
        answer,
        revision: change === "new_question" ? sql`${practiceQuestions.revision} + 1` : practiceQuestions.revision,
        updatedAt: new Date(),
      },
    })
    .returning({
      question: practiceQuestions.question,
      answer: practiceQuestions.answer,
      revision: practiceQuestions.revision,
    });
  if (!row) throw new Error(`Saving the practice question of lecture ${lectureId} returned no row.`);
  return { practice: { question: row.question, answer: row.answer }, revision: row.revision };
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

/** Counts tries at the current revision only, never who. The caller has checked that the viewer teaches the class. */
export async function getTeacherPracticeSummary(lectureId: string): Promise<TeacherPracticeSummary> {
  const [[current], [counts]] = await Promise.all([
    getDb()
      .select({ question: practiceQuestions.question, answer: practiceQuestions.answer, revision: practiceQuestions.revision })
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
      .innerJoin(
        practiceQuestions,
        and(
          eq(practiceQuestions.lectureId, practiceAttempts.lectureId),
          eq(practiceQuestions.revision, practiceAttempts.revision),
        ),
      )
      .where(eq(practiceAttempts.lectureId, lectureId)),
  ]);
  if (!counts) throw new Error(`Counting practice tries of lecture ${lectureId} returned no row.`);
  return {
    practice: current ? { question: current.question, answer: current.answer } : null,
    revision: current?.revision ?? null,
    ...counts,
  };
}
