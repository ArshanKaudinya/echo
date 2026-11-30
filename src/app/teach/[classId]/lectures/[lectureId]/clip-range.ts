import { KEY_MOMENT_CLIP_MS } from "@/contracts/enums";
import type { AudioChunk } from "@/contracts/lines";
import type { KeyMoment } from "@/contracts/moments";

/** A stretch of the lecture's timeline, in ms from its start. */
export type ClipRange = { startMs: number; endMs: number };

export type ClipStart = { chunkIndex: number; offsetSeconds: number };

/** The stored file that holds the start of the clip, and where in that file it starts. */
export function clipStart(audio: readonly AudioChunk[], startMs: number): ClipStart | null {
  const chunkIndex = audio.findIndex((chunk) => startMs >= chunk.startMs && startMs < chunk.endMs);
  if (chunkIndex === -1) return null;
  return { chunkIndex, offsetSeconds: (startMs - audio[chunkIndex]!.startMs) / 1000 };
}

/** Whether playback `currentSeconds` into `chunk` has reached the clip's end. */
export function reachedClipEnd(chunk: AudioChunk, currentSeconds: number, endMs: number): boolean {
  return chunk.startMs + currentSeconds * 1000 >= endMs;
}

/** From the moment to the next one, or KEY_MOMENT_CLIP_MS at most; `moments` are in lecture order. */
export function keyMomentClip(moments: readonly KeyMoment[], index: number): ClipRange | null {
  const moment = moments[index];
  if (!moment) return null;
  const capMs = moment.atMs + KEY_MOMENT_CLIP_MS;
  const next = moments[index + 1];
  return { startMs: moment.atMs, endMs: next && next.atMs > moment.atMs ? Math.min(next.atMs, capMs) : capMs };
}
