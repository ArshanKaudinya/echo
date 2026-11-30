import "server-only";
import { and, eq, sql } from "drizzle-orm";
import type { SessionUser } from "@/contracts/session";
import { getDb } from "@/db/client";
import { doubts, memberships } from "@/db/schema";
import { doubtTaughtBy } from "./taught-by";

export type RemoveDoubtOutcome = "removed" | "not_found" | "not_author";

/**
 * Its author, while still a member of the class, removes the doubt; the class teacher hides it. Either way the row goes,
 * its votes cascade, and the author's question, which sharing never changed, is private again with its own status.
 */
export async function removeDoubt(doubtId: string, viewer: SessionUser): Promise<RemoveDoubtOutcome> {
  if (viewer.role === "teacher") {
    const hidden = await getDb().delete(doubts).where(doubtTaughtBy(doubtId, viewer.userId)).returning({ id: doubts.id });
    return hidden.length > 0 ? "removed" : "not_found";
  }

  const [doubt] = await getDb()
    .select({ postedByViewer: sql<boolean>`${doubts.authorId} = ${viewer.userId}` })
    .from(doubts)
    .innerJoin(memberships, and(eq(memberships.classId, doubts.classId), eq(memberships.userId, viewer.userId)))
    .where(eq(doubts.id, doubtId))
    .limit(1);
  if (!doubt) return "not_found";
  if (!doubt.postedByViewer) return "not_author";

  await getDb()
    .delete(doubts)
    .where(and(eq(doubts.id, doubtId), eq(doubts.authorId, viewer.userId)));
  return "removed";
}
