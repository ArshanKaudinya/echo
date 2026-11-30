import "server-only";
import { and, desc, eq, exists, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { ClassDoubt } from "@/contracts/student";
import { getDb } from "@/db/client";
import { doubtVotes, doubts, lectures, memberships, transcriptLines } from "@/db/schema";

const CLASS_DOUBT_LIMIT = 100;

const voteCount = sql<number>`count(${doubtVotes.userId})::int`;

/** Anonymous: the author is only ever compared with the viewer, never selected. */
function selectClassDoubtsFor(viewerId: string) {
  const viewerVote = alias(doubtVotes, "viewer_vote");
  const votedByViewer = exists(
    getDb()
      .select({ doubtId: viewerVote.doubtId })
      .from(viewerVote)
      .where(and(eq(viewerVote.doubtId, doubts.id), eq(viewerVote.userId, viewerId))),
  );
  return getDb()
    .select({
      id: doubts.id,
      text: doubts.text,
      citedLine: { id: transcriptLines.id, startMs: transcriptLines.startMs, text: transcriptLines.text },
      voteCount,
      votedByMe: sql<boolean>`${votedByViewer}`,
      postedByMe: sql<boolean>`${doubts.authorId} = ${viewerId}`,
      cleared: sql<boolean>`${doubts.clearedAt} is not null`,
      teacherReply: doubts.teacherReply,
      teacherRepliedAt: doubts.teacherRepliedAt,
      createdAt: doubts.createdAt,
    })
    .from(doubts)
    .leftJoin(transcriptLines, eq(transcriptLines.id, doubts.citedLineId))
    .leftJoin(doubtVotes, eq(doubtVotes.doubtId, doubts.id))
    .groupBy(doubts.id, transcriptLines.id)
    .$dynamic();
}

type ClassDoubtRow = Awaited<ReturnType<typeof selectClassDoubtsFor>>[number];

function toClassDoubt({ teacherReply, teacherRepliedAt, createdAt, ...row }: ClassDoubtRow): ClassDoubt {
  return {
    ...row,
    teacherReply:
      teacherReply === null || teacherRepliedAt === null ? null : { text: teacherReply, repliedAt: teacherRepliedAt.toISOString() },
    createdAt: createdAt.toISOString(),
  };
}

/** Most votes first, then newest. */
export async function listClassDoubts(lectureId: string, viewerId: string): Promise<ClassDoubt[]> {
  const rows = await selectClassDoubtsFor(viewerId)
    .where(eq(doubts.lectureId, lectureId))
    .orderBy(desc(voteCount), desc(doubts.createdAt), desc(doubts.id))
    .limit(CLASS_DOUBT_LIMIT);
  return rows.map(toClassDoubt);
}

export async function findClassDoubt(doubtId: string, viewerId: string): Promise<ClassDoubt | null> {
  const [row] = await selectClassDoubtsFor(viewerId).where(eq(doubts.id, doubtId));
  return row ? toClassDoubt(row) : null;
}

export type SetVoteOutcome = { kind: "updated"; doubt: ClassDoubt } | { kind: "doubt_not_found" } | { kind: "own_doubt" };

/**
 * Votes are for classmates: members of the doubt's class other than its author, while its lecture is shared. Both
 * directions are idempotent.
 */
export async function setVote(doubtId: string, studentId: string, voted: boolean): Promise<SetVoteOutcome> {
  const [doubt] = await getDb()
    .select({ postedByStudent: sql<boolean>`${doubts.authorId} = ${studentId}` })
    .from(doubts)
    .innerJoin(memberships, and(eq(memberships.classId, doubts.classId), eq(memberships.userId, studentId)))
    .innerJoin(lectures, and(eq(lectures.id, doubts.lectureId), eq(lectures.status, "published")))
    .where(eq(doubts.id, doubtId))
    .limit(1);
  if (!doubt) return { kind: "doubt_not_found" };
  if (doubt.postedByStudent) return { kind: "own_doubt" };

  if (voted) {
    await getDb().insert(doubtVotes).values({ doubtId, userId: studentId }).onConflictDoNothing();
  } else {
    await getDb().delete(doubtVotes).where(and(eq(doubtVotes.doubtId, doubtId), eq(doubtVotes.userId, studentId)));
  }

  const updated = await findClassDoubt(doubtId, studentId);
  return updated ? { kind: "updated", doubt: updated } : { kind: "doubt_not_found" };
}
