import { KEY_MOMENT_CLIP_MS } from "@/contracts/enums";
import type { StartHereMoment } from "@/contracts/moments";

export type Clip = { startMs: number; endMs: number };

/** A moment plays until the next later moment starts, or for KEY_MOMENT_CLIP_MS, whichever comes first. Expects lecture order. */
export function momentClip(moments: readonly StartHereMoment[], index: number): Clip | null {
  const moment = moments[index];
  if (!moment) return null;
  const capMs = moment.atMs + KEY_MOMENT_CLIP_MS;
  const next = moments.slice(index + 1).find((later) => later.atMs > moment.atMs);
  return { startMs: moment.atMs, endMs: next ? Math.min(next.atMs, capMs) : capMs };
}
