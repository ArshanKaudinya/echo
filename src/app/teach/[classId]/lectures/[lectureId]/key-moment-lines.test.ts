import { describe, expect, it } from "vitest";
import { titledMomentsByLine } from "./key-moment-lines";

const lines = [
  { id: "l1", startMs: 0 },
  { id: "l2", startMs: 10_000 },
  { id: "l3", startMs: 20_000 },
];

describe("titledMomentsByLine", () => {
  it("puts a moment made from a line on that line", () => {
    const moments = [{ id: "m1", atMs: 10_000, title: "Why leaves are green" }];

    expect(titledMomentsByLine(lines, moments)).toEqual(new Map([["l2", "Why leaves are green"]]));
  });

  it("puts a moment marked mid-sentence on the line being spoken", () => {
    const moments = [{ id: "m1", atMs: 27_500, title: "Stomata" }];

    expect(titledMomentsByLine(lines, moments)).toEqual(new Map([["l3", "Stomata"]]));
  });

  it("leaves out untitled moments", () => {
    const moments = [{ id: "m1", atMs: 10_000, title: null }];

    expect(titledMomentsByLine(lines, moments)).toEqual(new Map());
  });

  it("keeps the first title when two moments fall in one line", () => {
    const moments = [
      { id: "m1", atMs: 11_000, title: "First" },
      { id: "m2", atMs: 12_000, title: "Second" },
    ];

    expect(titledMomentsByLine(lines, moments)).toEqual(new Map([["l2", "First"]]));
  });

  it("ignores a moment before the first line", () => {
    const moments = [{ id: "m1", atMs: 500, title: "Intro" }];

    expect(titledMomentsByLine([{ id: "late", startMs: 1_000 }], moments)).toEqual(new Map());
  });
});
