import { formatClock } from "@/app/_shared/format";

const MINUTE_MS = 60_000;
const CLOCK_BELOW_MS = 10 * MINUTE_MS;

/** Short lectures read as a clock ("4:05"), so they never round down to "0 min". */
export function formatLectureDuration(durationMs: number, minutesLabel: (minutes: number) => string): string {
  return durationMs < CLOCK_BELOW_MS ? formatClock(durationMs) : minutesLabel(Math.round(durationMs / MINUTE_MS));
}
