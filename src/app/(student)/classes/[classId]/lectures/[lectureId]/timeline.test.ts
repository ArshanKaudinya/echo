import { describe, expect, it } from "vitest";
import { durationOf, locate, positionOf } from "./timeline";

describe("locate", () => {
  it("finds the offset inside the chunk that covers the position", () => {
    const chunks = [
      { startMs: 0, endMs: 30_000 },
      { startMs: 30_000, endMs: 60_000 },
      { startMs: 60_000, endMs: 75_000 },
    ];

    expect(locate(chunks, 0)).toEqual({ index: 0, offsetMs: 0 });
    expect(locate(chunks, 12_500)).toEqual({ index: 0, offsetMs: 12_500 });
    expect(locate(chunks, 61_000)).toEqual({ index: 2, offsetMs: 1_000 });
  });

  it("starts the next chunk at a boundary between two chunks", () => {
    const chunks = [
      { startMs: 0, endMs: 30_000 },
      { startMs: 30_000, endMs: 60_000 },
    ];

    expect(locate(chunks, 30_000)).toEqual({ index: 1, offsetMs: 0 });
  });

  it("snaps a position inside a gap to the start of the next chunk", () => {
    const chunks = [
      { startMs: 0, endMs: 30_000 },
      { startMs: 60_000, endMs: 90_000 },
    ];

    expect(locate(chunks, 45_000)).toEqual({ index: 1, offsetMs: 0 });
  });

  it("snaps a position before the first chunk to its start", () => {
    const chunks = [{ startMs: 30_000, endMs: 60_000 }];

    expect(locate(chunks, 0)).toEqual({ index: 0, offsetMs: 0 });
    expect(locate(chunks, -5_000)).toEqual({ index: 0, offsetMs: 0 });
  });

  it("puts a position at or past the end on the last chunk's end", () => {
    const chunks = [
      { startMs: 0, endMs: 30_000 },
      { startMs: 30_000, endMs: 52_000 },
    ];

    expect(locate(chunks, 52_000)).toEqual({ index: 1, offsetMs: 22_000 });
    expect(locate(chunks, 99_000)).toEqual({ index: 1, offsetMs: 22_000 });
  });

  it("finds the right chunk in a long lecture", () => {
    const chunks = Array.from({ length: 100 }, (_, index) => ({ startMs: index * 30_000, endMs: (index + 1) * 30_000 }));

    expect(locate(chunks, 1_234_567)).toEqual({ index: 41, offsetMs: 4_567 });
  });

  it("returns null when there is no audio", () => {
    expect(locate([], 10_000)).toBeNull();
  });
});

describe("positionOf", () => {
  it("adds the offset to the chunk's start on the lecture timeline", () => {
    const chunks = [
      { startMs: 0, endMs: 30_000 },
      { startMs: 60_000, endMs: 90_000 },
    ];

    expect(positionOf(chunks, 1, 4_000)).toBe(64_000);
  });

  it("refuses an index with no chunk", () => {
    expect(() => positionOf([{ startMs: 0, endMs: 30_000 }], 1, 0)).toThrow(RangeError);
  });
});

describe("durationOf", () => {
  it("is the end of the last chunk, gaps included", () => {
    const chunks = [
      { startMs: 0, endMs: 30_000 },
      { startMs: 60_000, endMs: 81_500 },
    ];

    expect(durationOf(chunks)).toBe(81_500);
  });

  it("is zero with no audio", () => {
    expect(durationOf([])).toBe(0);
  });
});
