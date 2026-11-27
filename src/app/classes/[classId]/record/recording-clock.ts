/** Counts recorded time only: paused stretches are excluded. */
export type RecordingClock = { accumulatedMs: number; runningSince: number | null };

export const IDLE_CLOCK: RecordingClock = { accumulatedMs: 0, runningSince: null };

export function runClock(clock: RecordingClock, now: number): RecordingClock {
  return clock.runningSince === null ? { ...clock, runningSince: now } : clock;
}

export function pauseClock(clock: RecordingClock, now: number): RecordingClock {
  return { accumulatedMs: elapsedMs(clock, now), runningSince: null };
}

export function elapsedMs(clock: RecordingClock, now: number): number {
  return Math.round(clock.accumulatedMs + (clock.runningSince === null ? 0 : now - clock.runningSince));
}
