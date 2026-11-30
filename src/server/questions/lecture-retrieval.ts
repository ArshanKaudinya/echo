import "server-only";
import { cosineDistance, eq, sql } from "drizzle-orm";
import { RETRIEVAL_TOP_K } from "@/contracts/enums";
import type { TranscriptLine } from "@/contracts/lines";
import { getDb } from "@/db/client";
import { segments, transcriptLines } from "@/db/schema";
import { readLectureCoverage } from "@/server/lectures/lectures";

/** Lines on each side of the line a student asked about that the model also sees. */
const CONTEXT_LINE_RADIUS = 3;

interface LineRow extends Record<string, unknown> {
  id: string;
  start_ms: number;
  end_ms: number;
  text: string;
}

/**
 * The transcript lines of the lecture's RETRIEVAL_TOP_K segments nearest the question, in time order.
 *
 * Ranks every embedded segment of the lecture exactly. The materialized CTE keeps the planner off the HNSW index, whose
 * filtered scans can return fewer rows than asked for.
 */
export async function findNearestLectureLines(
  lectureId: string,
  queryEmbedding: readonly number[],
): Promise<TranscriptLine[]> {
  const distance = cosineDistance(segments.embedding, [...queryEmbedding]);
  const { rows } = await getDb().execute<LineRow>(sql`
    with candidates as materialized (
      select ${segments.id} as segment_id, ${distance} as distance
      from ${segments}
      where ${segments.lectureId} = ${lectureId}
        and ${segments.embedding} is not null
    ),
    nearest as (
      select segment_id from candidates order by distance, segment_id limit ${RETRIEVAL_TOP_K}
    )
    select ${transcriptLines.id} as id, ${transcriptLines.startMs} as start_ms, ${transcriptLines.endMs} as end_ms,
           ${transcriptLines.text} as text
    from ${transcriptLines}
    where ${transcriptLines.segmentId} in (select segment_id from nearest)
    order by ${transcriptLines.startMs}, ${transcriptLines.id}
  `);
  return rows.map(toTranscriptLine);
}

export async function lectureHasLines(lectureId: string): Promise<boolean> {
  const [line] = await getDb()
    .select({ id: transcriptLines.id })
    .from(transcriptLines)
    .where(eq(transcriptLines.lectureId, lectureId))
    .limit(1);
  return line !== undefined;
}

/** The line and up to CONTEXT_LINE_RADIUS lines either side of it, in time order; empty when the line is not in the lecture. */
export async function findLinesAround(lectureId: string, lineId: string): Promise<TranscriptLine[]> {
  const { rows } = await getDb().execute<LineRow>(sql`
    with ordered as (
      select ${transcriptLines.id} as id, ${transcriptLines.startMs} as start_ms, ${transcriptLines.endMs} as end_ms,
             ${transcriptLines.text} as text,
             row_number() over (order by ${transcriptLines.startMs}, ${transcriptLines.id}) as position
      from ${transcriptLines}
      where ${transcriptLines.lectureId} = ${lectureId}
    ),
    anchor as (
      select position from ordered where id = ${lineId}
    )
    select ordered.id, ordered.start_ms, ordered.end_ms, ordered.text
    from ordered, anchor
    where ordered.position between anchor.position - ${CONTEXT_LINE_RADIUS} and anchor.position + ${CONTEXT_LINE_RADIUS}
    order by ordered.position
  `);
  return rows.map(toTranscriptLine);
}

function toTranscriptLine(row: LineRow): TranscriptLine {
  return { id: row.id, startMs: row.start_ms, endMs: row.end_ms, text: row.text };
}

/** True when some part of the lecture failed transcription or never arrived, so its words can't be searched. */
export async function lectureHasUncaptionedParts(lectureId: string): Promise<boolean> {
  const coverage = await readLectureCoverage(lectureId);
  return coverage.failedParts > 0 || coverage.missingPositions.length > 0;
}
