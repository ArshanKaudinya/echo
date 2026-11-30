import "server-only";
import { and, eq, isNull, ne } from "drizzle-orm";
import type { AdapterFailure } from "@/contracts/adapters";
import type { Lecture } from "@/contracts/lectures";
import { hasRecordingGaps, type LectureCoverage } from "@/contracts/teacher";
import { getDb } from "@/db/client";
import { lectures, segments } from "@/db/schema";
import { getEmbeddings } from "@/server/adapters";
import type { Deadline } from "@/server/deadline";
import { readLecture, readLectureCoverage } from "./lectures";

export type PublishOutcome =
  | { ok: true; lecture: Lecture }
  | { ok: false; reason: "still_recording" | "empty_lecture" }
  | { ok: false; reason: "recording_has_gaps"; coverage: LectureCoverage }
  | AdapterFailure;

/**
 * Embeds any segment that upload couldn't, then marks the lecture published. A draft with missing or uncaptioned
 * parts is published only once the teacher has accepted the gaps. Publishing again embeds segments that are still
 * missing, so it also repairs a published lecture. A lecture with no recorded audio can't be published; segments are
 * never removed from a lecture, so a count above zero can't go stale. Nothing is written until every embedding is in
 * hand, so running out of time leaves the lecture as it was.
 */
export async function publishLecture(
  lecture: Lecture,
  { acceptGaps, deadline }: { acceptGaps: boolean; deadline: Deadline },
): Promise<PublishOutcome> {
  if (lecture.status === "recording") return { ok: false, reason: "still_recording" };
  if (lecture.segmentCount === 0) return { ok: false, reason: "empty_lecture" };
  if (lecture.status === "draft" && !acceptGaps) {
    const coverage = await readLectureCoverage(lecture.id);
    if (hasRecordingGaps(coverage)) return { ok: false, reason: "recording_has_gaps", coverage };
  }

  const missing = await listSegmentsMissingEmbeddings(lecture.id);
  const embedded = missing.length === 0 ? { ok: true as const, value: [] } : await embed(missing, deadline);
  if (!embedded.ok) return embedded;

  await getDb().transaction(async (tx) => {
    await tx.select({ id: lectures.id }).from(lectures).where(eq(lectures.id, lecture.id)).for("update");
    for (const { segmentId, embedding } of embedded.value) {
      await tx.update(segments).set({ embedding }).where(eq(segments.id, segmentId));
    }
    await tx
      .update(lectures)
      .set({ status: "published", publishedAt: new Date() })
      .where(and(eq(lectures.id, lecture.id), eq(lectures.status, "draft")));
  });

  const published = await readLecture(lecture.id);
  if (!published) throw new Error(`Lecture ${lecture.id} vanished while publishing.`);
  return { ok: true, lecture: published };
}

type MissingEmbedding = { id: string; text: string };
type SegmentEmbedding = { segmentId: string; embedding: number[] };

function listSegmentsMissingEmbeddings(lectureId: string): Promise<MissingEmbedding[]> {
  return getDb()
    .select({ id: segments.id, text: segments.text })
    .from(segments)
    .where(and(eq(segments.lectureId, lectureId), ne(segments.text, ""), isNull(segments.embedding)))
    .orderBy(segments.position);
}

async function embed(
  missing: MissingEmbedding[],
  deadline: Deadline,
): Promise<{ ok: true; value: SegmentEmbedding[] } | AdapterFailure> {
  const result = await getEmbeddings(deadline).embed(
    missing.map((segment) => segment.text),
    "document",
  );
  if (!result.ok) return result;
  if (result.value.length !== missing.length) {
    return {
      ok: false,
      reason: "provider_error",
      message: `Expected ${missing.length} embeddings, got ${result.value.length}.`,
    };
  }
  return {
    ok: true,
    value: result.value.map((embedding, index) => ({ segmentId: missing[index]!.id, embedding })),
  };
}
