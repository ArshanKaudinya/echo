const MINUTE_MS = 60_000;

type LineAsks = { startMs: number; askCount: number };

/** Questions asked about each started minute. */
export function asksByMinute(lines: LineAsks[], durationMs: number): number[] {
  const minutes = Math.ceil(durationMs / MINUTE_MS);
  const bins = Array.from({ length: minutes }, () => 0);
  if (minutes === 0) return bins;

  for (const { startMs, askCount } of lines) {
    bins[Math.min(Math.floor(startMs / MINUTE_MS), minutes - 1)]! += askCount;
  }
  return bins;
}
