import "server-only";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import type { TeacherClassDoubt } from "@/contracts/teacher";
import { getDb } from "@/db/client";
import { classes, doubtVotes, doubts, transcriptLines } from "@/db/schema";

const voteCount = sql<number>`count(${doubtVotes.userId})::int`;

/** Doubts are anonymous: the author is never selected. */
function selectTeacherClassDoubts() {
  return getDb()
    .select({
      id: doubts.id,
      text: doubts.text,
      voteCount,
      clearedAt: doubts.clearedAt,
      teacherReply: doubts.teacherReply,
      teacherRepliedAt: doubts.teacherRepliedAt,
      createdAt: doubts.createdAt,
      lineId: transcriptLines.id,
      lineStartMs: transcriptLines.startMs,
      lineText: transcriptLines.text,
    })
    .from(doubts)
    .leftJoin(transcriptLines, eq(transcriptLines.id, sql`coalesce(${doubts.contextLineId}, ${doubts.citedLineId})`))
    .leftJoin(doubtVotes, eq(doubtVotes.doubtId, doubts.id))
    .groupBy(doubts.id, transcriptLines.id)
    .$dynamic();
}

type TeacherClassDoubtRow = Awaited<ReturnType<typeof selectTeacherClassDoubts>>[number];

function toTeacherClassDoubt({
  clearedAt,
  createdAt,
  lineId,
  lineStartMs,
  lineText,
  teacherReply,
  teacherRepliedAt,
  ...row
}: TeacherClassDoubtRow): TeacherClassDoubt {
  const line = lineId !== null && lineStartMs !== null && lineText !== null ? { id: lineId, startMs: lineStartMs, text: lineText } : null;
  return {
    ...row,
    line,
    cleared: clearedAt !== null,
    teacherReply:
      teacherReply === null || teacherRepliedAt === null ? null : { text: teacherReply, repliedAt: teacherRepliedAt.toISOString() },
    createdAt: createdAt.toISOString(),
  };
}

/** Not yet taken up first, then most votes, then newest. */
export async function listTeacherClassDoubts(lectureId: string): Promise<TeacherClassDoubt[]> {
  const rows = await selectTeacherClassDoubts()
    .where(eq(doubts.lectureId, lectureId))
    .orderBy(asc(sql`${doubts.clearedAt} is not null`), desc(voteCount), desc(doubts.createdAt), desc(doubts.id));
  return rows.map(toTeacherClassDoubt);
}

export async function findTeacherClassDoubt(doubtId: string): Promise<TeacherClassDoubt | null> {
  const [row] = await selectTeacherClassDoubts().where(eq(doubts.id, doubtId));
  return row ? toTeacherClassDoubt(row) : null;
}

/** Null when the doubt doesn't exist or is on another teacher's class. Taking up a doubt again keeps its first time. */
export async function setCleared(doubtId: string, teacherId: string, cleared: boolean): Promise<TeacherClassDoubt | null> {
  const updated = await getDb()
    .update(doubts)
    .set({ clearedAt: cleared ? sql`coalesce(${doubts.clearedAt}, now())` : null })
    .where(
      and(
        eq(doubts.id, doubtId),
        inArray(doubts.classId, getDb().select({ id: classes.id }).from(classes).where(eq(classes.teacherId, teacherId))),
      ),
    )
    .returning({ id: doubts.id });
  if (updated.length === 0) return null;
  return findTeacherClassDoubt(doubtId);
}
