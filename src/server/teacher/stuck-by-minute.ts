import { STUCK_SPILL } from "@/contracts/enums";

const MINUTE_MS = 60_000;

/** Questions asked about each started minute, unsmoothed. */
export function asksByMinute(lines: { startMs: number; askCount: number }[], durationMs: number): number[] {
  const minutes = Math.ceil(durationMs / MINUTE_MS);
  const bins = Array.from({ length: minutes }, () => 0);
  for (const { startMs, askCount } of lines) {
    if (minutes === 0) break;
    bins[Math.min(Math.floor(startMs / MINUTE_MS), minutes - 1)]! += askCount;
  }
  return bins;
}

export function stuckByMinute(lines: { startMs: number; askCount: number }[], durationMs: number): number[] {
  const minutes = Math.ceil(durationMs / MINUTE_MS);
  const bins = Array.from({ length: minutes }, () => 0);
  if (minutes === 0) return bins;

  for (const { startMs, askCount } of lines) {
    const minute = Math.min(Math.floor(startMs / MINUTE_MS), minutes - 1);
    bins[minute]! += askCount;
    if (minute > 0) bins[minute - 1]! += STUCK_SPILL * askCount;
    if (minute < minutes - 1) bins[minute + 1]! += STUCK_SPILL * askCount;
  }
  return bins;
}
