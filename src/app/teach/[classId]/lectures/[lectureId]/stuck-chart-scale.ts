const MIN_BAR_PX = 4;
const BAR_RANGE_PX = 84;
const HIGH_SHARE = 0.6;
const MEDIUM_SHARE = 0.3;
const AXIS_FRACTIONS = [0, 0.25, 0.5, 0.75, 1];
const MINUTE_MS = 60_000;

export type StuckTone = "high" | "medium" | "low";

export type StuckBar = { heightPx: number; tone: StuckTone };

/** `max` is the largest value on the chart; with no asks at all every bar is flat. */
export function stuckBar(value: number, max: number): StuckBar {
  if (max <= 0) return { heightPx: MIN_BAR_PX, tone: "low" };
  const share = value / max;
  return {
    heightPx: MIN_BAR_PX + Math.round(share * BAR_RANGE_PX),
    tone: share > HIGH_SHARE ? "high" : share > MEDIUM_SHARE ? "medium" : "low",
  };
}

/** Whole minutes at 0, 25, 50, 75 and 100% of the lecture. */
export function stuckAxisMinutes(durationMs: number): number[] {
  return AXIS_FRACTIONS.map((fraction) => Math.round((fraction * durationMs) / MINUTE_MS));
}
