import { describe, expect, it } from "vitest";
import { asksByMinute } from "./stuck-by-minute";

describe("asksByMinute", () => {
  it("has one bin per started minute", () => {
    expect(asksByMinute([], 150_000)).toEqual([0, 0, 0]);
  });

  it("counts one question at 1:30 once, in minute 1–2, and nothing in the minutes around it", () => {
    expect(asksByMinute([{ startMs: 90_000, askCount: 1 }], 180_000)).toEqual([0, 1, 0]);
  });

  it("adds whole counts from lines in the same minute", () => {
    expect(asksByMinute([{ startMs: 61_000, askCount: 1 }, { startMs: 119_000, askCount: 2 }], 120_000)).toEqual([0, 3]);
  });

  it("keeps every ask in the only bin of a lecture shorter than a minute", () => {
    expect(asksByMinute([{ startMs: 10_000, askCount: 2 }, { startMs: 40_000, askCount: 1 }], 45_000)).toEqual([3]);
  });

  it("puts a line starting exactly at the end of the lecture in the last minute", () => {
    expect(asksByMinute([{ startMs: 120_000, askCount: 1 }], 120_000)).toEqual([0, 1]);
  });

  it("is empty for an empty lecture, even with lines", () => {
    expect(asksByMinute([{ startMs: 0, askCount: 4 }], 0)).toEqual([]);
  });
});
