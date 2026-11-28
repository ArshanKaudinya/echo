import type { AudioChunk } from "@/contracts/student";

/** A point inside one chunk: which chunk, and how far into its file. */
export type ChunkPosition = { index: number; offsetMs: number };

type TimelineChunk = Pick<AudioChunk, "startMs" | "endMs">;

/**
 * Finds the chunk that plays at a lecture position. A position in a gap snaps to the start of the next chunk, and a
 * position past the end to the end of the last one. Null when there is no audio.
 */
export function locate(chunks: readonly TimelineChunk[], positionMs: number): ChunkPosition | null {
  const last = chunks.at(-1);
  if (!last) return null;

  let low = 0;
  let high = chunks.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (chunks[middle]!.endMs > positionMs) high = middle;
    else low = middle + 1;
  }

  const chunk = chunks[low];
  if (!chunk) return { index: chunks.length - 1, offsetMs: last.endMs - last.startMs };
  return { index: low, offsetMs: Math.max(0, positionMs - chunk.startMs) };
}

export function positionOf(chunks: readonly TimelineChunk[], index: number, offsetMs: number): number {
  const chunk = chunks[index];
  if (!chunk) throw new RangeError(`No audio chunk at index ${index}`);
  return chunk.startMs + offsetMs;
}

export function durationOf(chunks: readonly TimelineChunk[]): number {
  return chunks.at(-1)?.endMs ?? 0;
}
