import "server-only";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import type { Doubt, DoubtWallResponse, PinnedFaq } from "@/contracts/doubts";
import type { SessionUser } from "@/contracts/session";
import { getDb } from "@/db/client";
import { classes, doubtVotes, doubts, faqs, lectures, memberships, questions } from "@/db/schema";
import { findAccessibleClass } from "@/server/classes/access";
import { faqColumns, toFaq } from "@/server/faqs/faq-store";

const WALL_DOUBT_LIMIT = 100;

const meTooCount = sql<number>`count(${doubtVotes.userId})::int`;

/** Doubts are anonymous: the author is only ever compared with the viewer, never selected. */
function selectDoubtsFor(viewerId: string) {
  return getDb()
    .select({
      id: doubts.id,
      text: doubts.text,
      createdAt: doubts.createdAt,
      meTooCount,
      meTooByMe: sql<boolean>`coalesce(bool_or(${doubtVotes.userId} = ${viewerId}), false)`,
      postedByMe: sql<boolean>`${doubts.authorId} = ${viewerId}`,
    })
    .from(doubts)
    .leftJoin(doubtVotes, eq(doubtVotes.doubtId, doubts.id))
    .groupBy(doubts.id)
    .$dynamic();
}

type DoubtRow = Awaited<ReturnType<typeof selectDoubtsFor>>[number];

function toDoubt(row: DoubtRow): Doubt {
  return { ...row, createdAt: row.createdAt.toISOString() };
}

async function findDoubt(doubtId: string, viewerId: string): Promise<Doubt | null> {
  const [row] = await selectDoubtsFor(viewerId).where(eq(doubts.id, doubtId));
  return row ? toDoubt(row) : null;
}

/** Null when the viewer neither teaches nor has joined the class. */
export async function loadDoubtWall(classId: string, viewer: SessionUser): Promise<DoubtWallResponse | null> {
  if (!(await findAccessibleClass(classId, viewer))) return null;

  const [doubtRows, pinnedFaqs] = await Promise.all([
    selectDoubtsFor(viewer.userId)
      .where(eq(doubts.classId, classId))
      .orderBy(desc(meTooCount), desc(doubts.createdAt), desc(doubts.id))
      .limit(WALL_DOUBT_LIMIT),
    listPinnedFaqs(classId),
  ]);
  return { pinnedFaqs, doubts: doubtRows.map(toDoubt) };
}

async function listPinnedFaqs(classId: string): Promise<PinnedFaq[]> {
  const rows = await getDb()
    .select({ ...faqColumns, lectureTopic: lectures.topic })
    .from(faqs)
    .innerJoin(lectures, eq(lectures.id, faqs.lectureId))
    .where(and(eq(lectures.classId, classId), eq(lectures.status, "published"), eq(faqs.status, "approved")))
    .orderBy(desc(faqs.approvedAt), desc(faqs.id));
  return rows.map(({ lectureTopic, ...faq }) => ({ ...toFaq(faq), lectureTopic }));
}

export type PostDoubtOutcome =
  | { kind: "posted"; doubt: Doubt }
  | { kind: "question_not_found" }
  | { kind: "follow_up" }
  | { kind: "already_posted" };

/** Posts one of the student's own questions in this class; the doubt's text is the question's final text. */
export async function postDoubt(classId: string, studentId: string, questionId: string): Promise<PostDoubtOutcome> {
  const [question] = await getDb()
    .select({
      parentQuestionId: questions.parentQuestionId,
      finalText: questions.finalText,
      lectureId: questions.lectureId,
      citedLineId: questions.citedLineId,
    })
    .from(questions)
    .where(and(eq(questions.id, questionId), eq(questions.classId, classId), eq(questions.studentId, studentId)))
    .limit(1);
  if (!question) return { kind: "question_not_found" };
  if (question.parentQuestionId !== null) return { kind: "follow_up" };
  if (question.lectureId === null) return { kind: "question_not_found" };

  const [posted] = await getDb()
    .insert(doubts)
    .values({
      classId,
      lectureId: question.lectureId,
      questionId,
      citedLineId: question.citedLineId,
      authorId: studentId,
      text: question.finalText,
    })
    .onConflictDoNothing({ target: doubts.questionId })
    .returning({ id: doubts.id });
  if (!posted) return { kind: "already_posted" };
  const doubt = await findDoubt(posted.id, studentId);
  if (!doubt) throw new Error(`Doubt ${posted.id} was removed as it was posted.`);
  return { kind: "posted", doubt };
}

export type MeTooOutcome = { kind: "updated"; doubt: Doubt } | { kind: "doubt_not_found" } | { kind: "own_doubt" };

/** "Me too" is for classmates: members of the doubt's class other than its author. */
async function checkMeTooAllowed(doubtId: string, studentId: string): Promise<MeTooOutcome | null> {
  const [doubt] = await getDb()
    .select({ postedByStudent: sql<boolean>`${doubts.authorId} = ${studentId}` })
    .from(doubts)
    .innerJoin(memberships, and(eq(memberships.classId, doubts.classId), eq(memberships.userId, studentId)))
    .where(eq(doubts.id, doubtId))
    .limit(1);
  if (!doubt) return { kind: "doubt_not_found" };
  if (doubt.postedByStudent) return { kind: "own_doubt" };
  return null;
}

export async function addMeToo(doubtId: string, studentId: string): Promise<MeTooOutcome> {
  const refused = await checkMeTooAllowed(doubtId, studentId);
  if (refused) return refused;
  await getDb().insert(doubtVotes).values({ doubtId, userId: studentId }).onConflictDoNothing();
  return refreshed(doubtId, studentId);
}

export async function removeMeToo(doubtId: string, studentId: string): Promise<MeTooOutcome> {
  const refused = await checkMeTooAllowed(doubtId, studentId);
  if (refused) return refused;
  await getDb().delete(doubtVotes).where(and(eq(doubtVotes.doubtId, doubtId), eq(doubtVotes.userId, studentId)));
  return refreshed(doubtId, studentId);
}

/** The teacher may remove the doubt between the vote and this read. */
async function refreshed(doubtId: string, studentId: string): Promise<MeTooOutcome> {
  const doubt = await findDoubt(doubtId, studentId);
  return doubt ? { kind: "updated", doubt } : { kind: "doubt_not_found" };
}

/** Resolves false when the doubt doesn't exist or is on another teacher's class. */
export async function removeDoubt(doubtId: string, teacherId: string): Promise<boolean> {
  const removed = await getDb()
    .delete(doubts)
    .where(
      and(
        eq(doubts.id, doubtId),
        inArray(doubts.classId, getDb().select({ id: classes.id }).from(classes).where(eq(classes.teacherId, teacherId))),
      ),
    )
    .returning({ id: doubts.id });
  return removed.length > 0;
}
