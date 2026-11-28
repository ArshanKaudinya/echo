import "server-only";
import { cosineDistance, sql } from "drizzle-orm";
import { TEACHER_ANSWERS_TOP_K } from "@/contracts/enums";
import type { AnswerReference } from "@/contracts/questions";
import { getDb } from "@/db/client";
import { lectures, questionSegments, questions, segments } from "@/db/schema";
import { audioUrl } from "@/server/storage";

/** Beyond this cosine distance, a corrected question is about something else. Calibrate from e2e runs. */
export const MAX_TEACHER_ANSWER_DISTANCE = 0.35;

/** A teacher's corrected answer to an earlier, similar question, with the class segments that question cited. */
export interface RelevantTeacherAnswer {
  question: string;
  answer: string;
  references: AnswerReference[];
}

interface CitedSegment {
  segment_id: string;
  lecture_id: string;
  lecture_topic: string;
  lecture_started_at: string;
  start_ms: number;
  audio_path: string;
}

interface TeacherAnswerRow extends Record<string, unknown> {
  question: string;
  answer: string;
  cited: CitedSegment[];
}

/**
 * The class's corrected questions nearest to the query, nearest first. Ranked exactly in a materialized CTE, like
 * segment retrieval; only citations from published lectures are attached.
 */
export async function findRelevantTeacherAnswers(
  classId: string,
  queryEmbedding: readonly number[],
): Promise<RelevantTeacherAnswer[]> {
  const { rows } = await getDb().execute<TeacherAnswerRow>(sql`
    with candidates as materialized (
      select ${questions.id} as id,
             ${questions.finalText} as question,
             ${questions.teacherAnswer} as answer,
             ${cosineDistance(questions.embedding, [...queryEmbedding])} as distance
      from ${questions}
      where ${questions.classId} = ${classId}
        and ${questions.teacherAnswer} is not null
        and ${questions.embedding} is not null
    ),
    nearest as (
      select * from candidates
      where distance <= ${MAX_TEACHER_ANSWER_DISTANCE}
      order by distance, id
      limit ${TEACHER_ANSWERS_TOP_K}
    )
    select nearest.question, nearest.answer, cited.segments as cited
    from nearest
    cross join lateral (
      select coalesce(
        json_agg(
          json_build_object(
            'segment_id', ${segments.id},
            'lecture_id', ${lectures.id},
            'lecture_topic', ${lectures.topic},
            'lecture_started_at', ${lectures.startedAt},
            'start_ms', ${segments.startMs},
            'audio_path', ${segments.audioPath}
          )
          order by ${questionSegments.rank}
        ),
        '[]'::json
      ) as segments
      from ${questionSegments}
      inner join ${segments} on ${segments.id} = ${questionSegments.segmentId}
      inner join ${lectures} on ${lectures.id} = ${segments.lectureId}
      where ${questionSegments.questionId} = nearest.id
        and ${lectures.status} = 'published'
    ) cited
    order by nearest.distance, nearest.id
  `);

  return rows.map((row) => ({
    question: row.question,
    answer: row.answer,
    references: row.cited.map((segment) => ({
      segmentId: segment.segment_id,
      lectureId: segment.lecture_id,
      lectureTopic: segment.lecture_topic,
      lectureStartedAt: new Date(segment.lecture_started_at).toISOString(),
      startMs: segment.start_ms,
      audioUrl: audioUrl(segment.audio_path),
    })),
  }));
}
