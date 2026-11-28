import { describe, expect, it } from "vitest";
import { elapsedMs, IDLE_CLOCK, pauseClock, runClock } from "./recording-clock";

describe("recording clock", () => {
  it("counts time since it started running", () => {
    const clock = runClock(IDLE_CLOCK, 1_000);

    expect(elapsedMs(clock, 31_000)).toBe(30_000);
  });

  it("leaves paused time out of the elapsed time", () => {
    const started = runClock(IDLE_CLOCK, 1_000);
    const paused = pauseClock(started, 41_000);
    const resumed = runClock(paused, 100_000);

    expect(elapsedMs(paused, 99_000)).toBe(40_000);
    expect(elapsedMs(resumed, 105_000)).toBe(45_000);
  });

  it("gives chunk boundaries that line up across a pause", () => {
    let clock = runClock(IDLE_CLOCK, 0);
    const firstChunk = { startMs: elapsedMs(clock, 0), endMs: elapsedMs(clock, 30_000) };
    const secondStart = elapsedMs(clock, 30_000);
    clock = pauseClock(clock, 42_000);
    const secondChunk = { startMs: secondStart, endMs: elapsedMs(clock, 42_000) };
    clock = runClock(clock, 300_000);
    const thirdChunk = { startMs: elapsedMs(clock, 300_000), endMs: elapsedMs(clock, 310_000) };

    expect([firstChunk, secondChunk, thirdChunk]).toEqual([
      { startMs: 0, endMs: 30_000 },
      { startMs: 30_000, endMs: 42_000 },
      { startMs: 42_000, endMs: 52_000 },
    ]);
  });

  it("ignores a second run while already running", () => {
    const clock = runClock(runClock(IDLE_CLOCK, 0), 5_000);

    expect(elapsedMs(clock, 10_000)).toBe(10_000);
  });
});
