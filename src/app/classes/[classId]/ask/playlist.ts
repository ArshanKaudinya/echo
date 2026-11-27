import type { AnswerReference } from "@/contracts/questions";
import type { Segment } from "@/contracts/segments";

/**
 * Where to start playing a lecture's segments (ordered by position) for a reference: its own segment, or, if that
 * segment has since been deleted, the first one starting at or after it. -1 when nothing is left to play.
 */
export function playlistStartIndex(
  segments: readonly Pick<Segment, "id" | "startMs">[],
  reference: Pick<AnswerReference, "segmentId" | "startMs">,
): number {
  const exact = segments.findIndex((segment) => segment.id === reference.segmentId);
  if (exact !== -1) return exact;
  return segments.findIndex((segment) => segment.startMs >= reference.startMs);
}
