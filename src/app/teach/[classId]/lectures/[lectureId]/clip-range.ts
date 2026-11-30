import type { AudioChunk } from "@/contracts/lines";

/** A stretch of the lecture's timeline, in ms from its start. */
export type ClipRange = { startMs: number; endMs: number };

export type ClipStart = { chunkIndex: number; offsetSeconds: number };

/** The stored file that holds the start of the clip, and where in that file it starts. */
export function clipStart(
  audio: readonly AudioChunk[],
  startMs: number,
): ClipStart | null {
  const chunkIndex = audio.findIndex(
    (chunk) => startMs >= chunk.startMs && startMs < chunk.endMs,
  );
  if (chunkIndex === -1) return null;
  return {
    chunkIndex,
    offsetSeconds: (startMs - audio[chunkIndex]!.startMs) / 1000,
  };
}

/** Whether playback `currentSeconds` into `chunk` has reached the clip's end. */
export function reachedClipEnd(
  chunk: AudioChunk,
  currentSeconds: number,
  endMs: number,
): boolean {
  return chunk.startMs + currentSeconds * 1000 >= endMs;
}
