import "server-only";
import { and, eq, isNull, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { questions } from "@/db/schema";

/**
 * Asks per transcript line, keyed by line id (see `LineAskCount` in src/contracts/lines.ts): each question about the
 * lecture counts once, at its context line if it has one, otherwise at its cited line. Asking for a simpler explanation
 * follows up a question already counted, so it adds nothing. Lines nobody asked about are absent.
 */
export async function countAsksByLine(lectureId: string): Promise<Record<string, number>> {
  const lineId = sql<string | null>`coalesce(${questions.contextLineId}, ${questions.citedLineId})`;
  const rows = await getDb()
    .select({ lineId, count: sql<number>`count(*)::int` })
    .from(questions)
    .where(and(eq(questions.lectureId, lectureId), isNull(questions.parentQuestionId)))
    .groupBy(lineId);
  return Object.fromEntries(rows.flatMap(({ lineId, count }) => (lineId === null ? [] : [[lineId, count]])));
}
