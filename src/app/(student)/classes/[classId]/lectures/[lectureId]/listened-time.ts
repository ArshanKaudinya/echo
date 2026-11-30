/** Playback runs at most this much faster than the chosen speed; anything faster is a jump, not listening. */
const PLAYBACK_RATE_SLACK = 1.5;

/** Where the playhead was, and when (a monotonic clock in ms). */
export type PlaybackSample = { positionMs: number; atMs: number };

/** Lecture time heard between two samples: none for a move backwards, or one faster than the audio could have played. */
export function heardBetween(from: PlaybackSample, to: PlaybackSample, speed: number): number {
  const advancedMs = to.positionMs - from.positionMs;
  const elapsedMs = to.atMs - from.atMs;
  if (advancedMs <= 0 || advancedMs > elapsedMs * speed * PLAYBACK_RATE_SLACK) return 0;
  return advancedMs;
}
