import { describe, expect, it } from "vitest";
import { stuckAxis, stuckBar } from "./stuck-chart-scale";

describe("stuckBar", () => {
  it("draws the busiest minute at full height in the strongest highlight", () => {
    expect(stuckBar(10, 10)).toEqual({ heightPx: 88, tone: "high" });
  });

  it("draws a minute with no asks at the minimum height", () => {
    expect(stuckBar(0, 10)).toEqual({ heightPx: 4, tone: "low" });
  });

  it("rounds the scaled height to whole pixels", () => {
    expect(stuckBar(1, 3)).toEqual({ heightPx: 32, tone: "medium" });
  });

  it("uses the mid highlight only above 30% of the busiest minute", () => {
    expect(stuckBar(3, 10).tone).toBe("low");
    expect(stuckBar(3.1, 10).tone).toBe("medium");
  });

  it("uses the strong highlight only above 60% of the busiest minute", () => {
    expect(stuckBar(6, 10).tone).toBe("medium");
    expect(stuckBar(6.1, 10).tone).toBe("high");
  });

  it("keeps every bar flat when nobody asked anything", () => {
    expect(stuckBar(0, 0)).toEqual({ heightPx: 4, tone: "low" });
  });
});

describe("stuckAxis", () => {
  it("labels quarters of a 42-minute lecture in whole minutes", () => {
    expect(stuckAxis(42 * 60_000)).toEqual({ unit: "minutes", ticks: [0, 11, 21, 32, 42] });
  });

  it("rounds a part-minute duration to the nearest minute when no label repeats", () => {
    expect(stuckAxis(4 * 60_000 + 50_000)).toEqual({ unit: "minutes", ticks: [0, 1, 2, 4, 5] });
  });

  it("labels a lecture too short for distinct minutes in whole seconds", () => {
    expect(stuckAxis(90_000)).toEqual({ unit: "clock", ticksMs: [0, 22_000, 45_000, 67_000, 90_000] });
  });

  it("shows each second once on a lecture of a few seconds", () => {
    expect(stuckAxis(2_000)).toEqual({ unit: "clock", ticksMs: [0, 1_000, 2_000] });
  });
});
