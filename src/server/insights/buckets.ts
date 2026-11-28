import type { DoubtBucket } from "@/contracts/insights";

/**
 * Every stretch of the lecture from the start to `durationMs`, with stretches nobody asked about at zero.
 * `counts` maps a stretch's index (start time divided by `bucketMs`) to its doubt count.
 */
export function fillBuckets(counts: ReadonlyMap<number, number>, durationMs: number, bucketMs: number): DoubtBucket[] {
  const bucketCount = Math.max(Math.ceil(durationMs / bucketMs), ...[...counts.keys()].map((index) => index + 1));
  return Array.from({ length: bucketCount }, (_, index) => ({
    startMs: index * bucketMs,
    doubtCount: counts.get(index) ?? 0,
  }));
}
