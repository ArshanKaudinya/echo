import "server-only";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import type { OpenClassDoubt } from "@/contracts/teacher";
import { getDb } from "@/db/client";
import { doubtVotes, doubts, lectures } from "@/db/schema";

const voteCount = sql<number>`count(${doubtVotes.userId})::int`;

/**
 * Exactly the doubts `TeacherClassCard.openDoubtCount` counts: on shared lectures and not yet taken up in class.
 * Most votes first, then newest. Doubts are anonymous: the author is never selected.
 */
export async function listOpenClassDoubts(classId: string): Promise<OpenClassDoubt[]> {
  return getDb()
    .select({ id: doubts.id, text: doubts.text, voteCount, lectureId: lectures.id, lectureTitle: lectures.topic })
    .from(doubts)
    .innerJoin(lectures, eq(lectures.id, doubts.lectureId))
    .leftJoin(doubtVotes, eq(doubtVotes.doubtId, doubts.id))
    .where(and(eq(lectures.classId, classId), eq(lectures.status, "published"), isNull(doubts.clearedAt)))
    .groupBy(doubts.id, lectures.id)
    .orderBy(desc(voteCount), desc(doubts.createdAt), desc(doubts.id));
}
