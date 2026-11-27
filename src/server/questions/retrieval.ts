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
 * Ranks every embedded segment of the class's published lectures exactly. The materialized CTE keeps the planner
 * off the HNSW index, whose filtered scans can return fewer than RETRIEVAL_TOP_K rows.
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
    )
    select segment_id, lecture_id, lecture_topic, lecture_started_at, start_ms, text, audio_path
    from candidates
    order by distance, segment_id
    limit ${RETRIEVAL_TOP_K}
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
