import "server-only";
import { cosineDistance, sql } from "drizzle-orm";
import type { AnswerReference } from "@/contracts/questions";
import { RETRIEVAL_TOP_K } from "@/contracts/enums";
import { getDb } from "@/db/client";
import { lectures, segments } from "@/db/schema";
import { audioUrl } from "@/server/storage";

export interface RetrievedSegment {
  reference: AnswerReference;
  text: string;
}

interface NearestSegmentRow extends Record<string, unknown> {
  segment_id: string;
  lecture_id: string;
  lecture_topic: string;
  lecture_started_at: Date;
  start_ms: number;
  text: string;
  audio_path: string;
}

/**
 * The RETRIEVAL_TOP_K nearest segments of the class's published lectures, then at most one more: the nearest segment
 * of a lecture none of those come from, so an answer can show what an earlier class it builds on said.
 *
 * Ranks every embedded segment exactly. The materialized CTE keeps the planner off the HNSW index, whose filtered
 * scans can return fewer rows than asked for.
 */
export async function findNearestPublishedSegments(
  classId: string,
  queryEmbedding: readonly number[],
): Promise<RetrievedSegment[]> {
  const distance = cosineDistance(segments.embedding, [...queryEmbedding]);
  const { rows } = await getDb().execute<NearestSegmentRow>(sql`
    with candidates as materialized (
      select ${segments.id} as segment_id,
             ${segments.lectureId} as lecture_id,
             ${lectures.topic} as lecture_topic,
             ${lectures.startedAt} as lecture_started_at,
             ${segments.startMs} as start_ms,
             ${segments.text} as text,
             ${segments.audioPath} as audio_path,
             ${distance} as distance
      from ${segments}
      inner join ${lectures} on ${lectures.id} = ${segments.lectureId}
      where ${lectures.classId} = ${classId}
        and ${lectures.status} = 'published'
        and ${segments.embedding} is not null
    ),
    ranked as (
      select *,
             row_number() over (order by distance, segment_id) as overall_rank,
             row_number() over (partition by lecture_id order by distance, segment_id) as lecture_rank
      from candidates
    ),
    nearest as (
      select * from ranked where overall_rank <= ${RETRIEVAL_TOP_K}
    ),
    other_lecture as (
      select * from ranked
      where lecture_rank = 1 and lecture_id not in (select lecture_id from nearest)
      order by overall_rank
      limit 1
    )
    select segment_id, lecture_id, lecture_topic, lecture_started_at, start_ms, text, audio_path
    from (select * from nearest union all select * from other_lecture) chosen
    order by overall_rank
  `);

  return rows.map((row) => ({
    reference: {
      segmentId: row.segment_id,
      lectureId: row.lecture_id,
      lectureTopic: row.lecture_topic,
      lectureStartedAt: new Date(row.lecture_started_at).toISOString(),
      startMs: row.start_ms,
      audioUrl: audioUrl(row.audio_path),
    },
    text: row.text,
  }));
}
