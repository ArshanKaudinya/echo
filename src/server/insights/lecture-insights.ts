import "server-only";
import { eq, sql } from "drizzle-orm";
import { INSIGHT_BUCKET_MINUTES } from "@/contracts/enums";
import type { LectureInsightsResponse } from "@/contracts/insights";
import { getDb } from "@/db/client";
import { segments } from "@/db/schema";
import { listLectureFaqs } from "@/server/faqs/faq-store";
import { fillBuckets } from "./buckets";

const BUCKET_MS = INSIGHT_BUCKET_MINUTES * 60_000;

interface BucketCountRow extends Record<string, unknown> {
  bucket: number;
  doubt_count: number;
}

export async function findLectureInsights(lectureId: string): Promise<LectureInsightsResponse> {
  const [counts, durationMs, faqs] = await Promise.all([
    countDoubtsByBucket(lectureId),
    lectureDurationMs(lectureId),
    listLectureFaqs(lectureId),
  ]);
  return {
    lectureId,
    bucketMinutes: INSIGHT_BUCKET_MINUTES,
    buckets: fillBuckets(counts, durationMs, BUCKET_MS),
    faqs,
  };
}

/** Each root question counts once, at the best-ranked segment it cited from this lecture. Follow-ups don't count. */
async function countDoubtsByBucket(lectureId: string): Promise<Map<number, number>> {
  const { rows } = await getDb().execute<BucketCountRow>(sql`
    select (start_ms / ${BUCKET_MS}::int) as bucket, count(*)::int as doubt_count
    from (
      select distinct on (q.id) s.start_ms
      from questions q
      inner join question_segments qs on qs.question_id = q.id
      inner join segments s on s.id = qs.segment_id
      where s.lecture_id = ${lectureId} and q.parent_question_id is null
      order by q.id, qs.rank
    ) cited
    group by bucket
  `);
  return new Map(rows.map((row) => [row.bucket, row.doubt_count]));
}

async function lectureDurationMs(lectureId: string): Promise<number> {
  const [row] = await getDb()
    .select({ durationMs: sql<number>`coalesce(max(${segments.endMs}), 0)` })
    .from(segments)
    .where(eq(segments.lectureId, lectureId));
  return row?.durationMs ?? 0;
}
