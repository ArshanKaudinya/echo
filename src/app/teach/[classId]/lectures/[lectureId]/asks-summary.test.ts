import { describe, expect, it } from "vitest";
import { asksSummary, isTooShortForChart } from "./asks-summary";

describe("isTooShortForChart", () => {
  it("is true below three minutes and false from three", () => {
    expect(isTooShortForChart(179_999)).toBe(true);
    expect(isTooShortForChart(180_000)).toBe(false);
  });
});

describe("asksSummary", () => {
  it("names the time of the only line students asked about", () => {
    expect(asksSummary([3, 0], [{ startMs: 14_000, askCount: 3 }])).toEqual({
      kind: "around",
      count: 3,
      atMs: 14_000,
      onTopLineOnly: true,
    });
  });

  it("counts every question and says the top line holds only some of them", () => {
    const mostAsked = [
      { startMs: 75_000, askCount: 4 },
      { startMs: 10_000, askCount: 1 },
    ];

    expect(asksSummary([1, 4], mostAsked)).toEqual({ kind: "around", count: 5, atMs: 75_000, onTopLineOnly: false });
  });

  it("has nothing to say when nobody asked", () => {
    expect(asksSummary([0, 0], [])).toEqual({ kind: "none" });
  });
});
