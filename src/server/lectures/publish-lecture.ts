import "server-only";
import { and, eq, isNull, ne } from "drizzle-orm";
import type { AdapterFailure } from "@/contracts/adapters";
import type { Lecture } from "@/contracts/lectures";
import type { Segment } from "@/contracts/segments";
import { getDb } from "@/db/client";
import { lectures, segments } from "@/db/schema";
import { getEmbeddings } from "@/server/adapters";
import { readLecture } from "./lectures";

export type PublishOutcome = { ok: true; lecture: Lecture } | { ok: false; reason: "still_recording" } | AdapterFailure;

/** Segments students can find by asking; the rest have no transcript. */
export function segmentsWithText(lectureSegments: readonly Segment[]): Segment[] {
  return lectureSegments.filter((segment) => segment.text.trim() !== "");
}

/**
 * Embeds any segment that upload couldn't, then marks the lecture published. Publishing again embeds segments that
 * are still missing, so it also repairs a published lecture.
 */
export async function publishLecture(lecture: Lecture): Promise<PublishOutcome> {
  if (lecture.status === "recording") return { ok: false, reason: "still_recording" };

  const missing = await listSegmentsMissingEmbeddings(lecture.id);
  const embedded = missing.length === 0 ? { ok: true as const, value: [] } : await embed(missing);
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

async function embed(missing: MissingEmbedding[]): Promise<{ ok: true; value: SegmentEmbedding[] } | AdapterFailure> {
  const result = await getEmbeddings().embed(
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
