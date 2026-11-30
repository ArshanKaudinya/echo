import { STUCK_CHART_MIN_MINUTES } from "@/contracts/enums";

const MINUTE_MS = 60_000;

/** Too short for a chart to say anything that one sentence can't. */
export function isTooShortForChart(durationMs: number): boolean {
  return durationMs < STUCK_CHART_MIN_MINUTES * MINUTE_MS;
}

export type AsksSummary =
  | { kind: "none" }
  /** `count` questions in all; `onTopLineOnly` when every one of them is about the most-asked line, at `atMs` */
  | { kind: "around"; count: number; atMs: number; onTopLineOnly: boolean };

/** `mostAsked` are the most-asked lines, most asked first. */
export function asksSummary(asksByMinute: readonly number[], mostAsked: readonly { startMs: number; askCount: number }[]): AsksSummary {
  const count = asksByMinute.reduce((sum, asks) => sum + asks, 0);
  const top = mostAsked[0];
  if (count === 0 || !top) return { kind: "none" };
  return { kind: "around", count, atMs: top.startMs, onTopLineOnly: top.askCount === count };
}
