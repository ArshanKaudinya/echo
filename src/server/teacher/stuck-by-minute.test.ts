import { describe, expect, it } from "vitest";
import { STUCK_SPILL } from "@/contracts/enums";
import { asksByMinute, stuckByMinute } from "./stuck-by-minute";

describe("asksByMinute", () => {
  it("counts one question at 1:30 once, in minute 1–2, and nothing in the minutes around it", () => {
    expect(asksByMinute([{ startMs: 90_000, askCount: 1 }], 180_000)).toEqual([0, 1, 0]);
  });

  it("adds whole counts from lines in the same minute", () => {
    expect(asksByMinute([{ startMs: 61_000, askCount: 1 }, { startMs: 119_000, askCount: 2 }], 120_000)).toEqual([0, 3]);
  });

  it("puts a line starting exactly at the end of the lecture in the last minute", () => {
    expect(asksByMinute([{ startMs: 120_000, askCount: 1 }], 120_000)).toEqual([0, 1]);
  });

  it("is empty for an empty lecture, even with lines", () => {
    expect(asksByMinute([{ startMs: 0, askCount: 4 }], 0)).toEqual([]);
  });
});

describe("stuckByMinute", () => {
  it("has one bin per started minute", () => {
    expect(stuckByMinute([], 150_000)).toEqual([0, 0, 0]);
  });

  it("is empty for an empty lecture, even with lines", () => {
    expect(stuckByMinute([{ startMs: 0, askCount: 4 }], 0)).toEqual([]);
  });

  it("keeps every ask in the only bin of a lecture shorter than a minute", () => {
    expect(stuckByMinute([{ startMs: 10_000, askCount: 2 }, { startMs: 40_000, askCount: 1 }], 45_000)).toEqual([3]);
  });

  it("spills into both neighbouring minutes", () => {
    expect(stuckByMinute([{ startMs: 90_000, askCount: 4 }], 180_000)).toEqual([
      4 * STUCK_SPILL,
      4,
      4 * STUCK_SPILL,
    ]);
  });

  it("spills only inwards from the first and last minutes", () => {
    const bins = stuckByMinute([{ startMs: 5_000, askCount: 2 }, { startMs: 170_000, askCount: 1 }], 180_000);

    expect(bins).toHaveLength(3);
    expect(bins[0]).toBe(2);
    expect(bins[1]).toBeCloseTo(3 * STUCK_SPILL);
    expect(bins[2]).toBe(1);
  });

  it("puts a line starting exactly at the end of the lecture in the last minute", () => {
    expect(stuckByMinute([{ startMs: 120_000, askCount: 1 }], 120_000)).toEqual([STUCK_SPILL, 1]);
  });

  it("adds asks from lines in the same minute", () => {
    const bins = stuckByMinute([{ startMs: 61_000, askCount: 1 }, { startMs: 119_000, askCount: 2 }], 120_000);

    expect(bins).toHaveLength(2);
    expect(bins[0]).toBeCloseTo(3 * STUCK_SPILL);
    expect(bins[1]).toBe(3);
  });
});
