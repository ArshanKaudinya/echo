import { STUCK_SPILL } from "@/contracts/enums";

const MINUTE_MS = 60_000;

type LineAsks = { startMs: number; askCount: number };

/** Questions asked about each started minute, unsmoothed. */
export function asksByMinute(lines: LineAsks[], durationMs: number): number[] {
  const minutes = Math.ceil(durationMs / MINUTE_MS);
  const bins = Array.from({ length: minutes }, () => 0);
  if (minutes === 0) return bins;

  for (const { startMs, askCount } of lines) {
    bins[Math.min(Math.floor(startMs / MINUTE_MS), minutes - 1)]! += askCount;
  }
  return bins;
}

/** Each minute's asks plus STUCK_SPILL of each neighbouring minute's, so a busy stretch reads as one hill. */
export function stuckByMinute(lines: LineAsks[], durationMs: number): number[] {
  const asks = asksByMinute(lines, durationMs);
  return asks.map((count, minute) => count + STUCK_SPILL * ((asks[minute - 1] ?? 0) + (asks[minute + 1] ?? 0)));
}
