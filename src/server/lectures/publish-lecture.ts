import "server-only";
import { and, eq } from "drizzle-orm";
import type { AdapterFailure } from "@/contracts/adapters";
import type { Lecture } from "@/contracts/lectures";
import type { Segment } from "@/contracts/segments";
import { getDb } from "@/db/client";
import { lectures, segments } from "@/db/schema";
import { getEmbeddings } from "@/server/adapters";
import { listSegments, readLecture } from "./lectures";

export type PublishOutcome = { ok: true; lecture: Lecture } | { ok: false; reason: "still_recording" } | AdapterFailure;

export function segmentsToEmbed(lectureSegments: readonly Segment[]): Segment[] {
  return lectureSegments.filter((segment) => segment.text.trim() !== "");
}

/** Embeds every segment with text, then marks the lecture published. Publishing twice is a no-op. */
export async function publishLecture(lecture: Lecture): Promise<PublishOutcome> {
  if (lecture.status === "published") return { ok: true, lecture };
  if (lecture.status === "recording") return { ok: false, reason: "still_recording" };

  const toEmbed = segmentsToEmbed(await listSegments(lecture.id));
  const embedded = toEmbed.length === 0 ? { ok: true as const, value: [] } : await embed(toEmbed);
  if (!embedded.ok) return embedded;

  await getDb().transaction(async (tx) => {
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

type SegmentEmbedding = { segmentId: string; embedding: number[] };

async function embed(toEmbed: Segment[]): Promise<{ ok: true; value: SegmentEmbedding[] } | AdapterFailure> {
  const result = await getEmbeddings().embed(
    toEmbed.map((segment) => segment.text),
    "document",
  );
  if (!result.ok) return result;
  if (result.value.length !== toEmbed.length) {
    return {
      ok: false,
      reason: "provider_error",
      message: `Expected ${toEmbed.length} embeddings, got ${result.value.length}.`,
    };
  }
  return {
    ok: true,
    value: result.value.map((embedding, index) => ({ segmentId: toEmbed[index]!.id, embedding })),
  };
}
