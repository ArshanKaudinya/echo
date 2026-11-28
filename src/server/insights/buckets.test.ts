import { describe, expect, it } from "vitest";
import { fillBuckets } from "./buckets";

const FIVE_MINUTES_MS = 5 * 60_000;

describe("fillBuckets", () => {
  it("returns no stretches for a lecture with no recording", () => {
    expect(fillBuckets(new Map(), 0, FIVE_MINUTES_MS)).toEqual([]);
  });

  it("fills every stretch up to the end of the recording, with zero where nobody asked", () => {
    const counts = new Map([[2, 4]]);

    expect(fillBuckets(counts, 17 * 60_000, FIVE_MINUTES_MS)).toEqual([
      { startMs: 0, doubtCount: 0 },
      { startMs: 300_000, doubtCount: 0 },
      { startMs: 600_000, doubtCount: 4 },
      { startMs: 900_000, doubtCount: 0 },
    ]);
  });

  it("adds no empty stretch when the recording ends exactly on a boundary", () => {
    const counts = new Map([[0, 1]]);

    expect(fillBuckets(counts, 10 * 60_000, FIVE_MINUTES_MS)).toEqual([
      { startMs: 0, doubtCount: 1 },
      { startMs: 300_000, doubtCount: 0 },
    ]);
  });

  it("keeps a count that falls after the given duration", () => {
    const counts = new Map([[3, 2]]);

    expect(fillBuckets(counts, 6 * 60_000, FIVE_MINUTES_MS)).toEqual([
      { startMs: 0, doubtCount: 0 },
      { startMs: 300_000, doubtCount: 0 },
      { startMs: 600_000, doubtCount: 0 },
      { startMs: 900_000, doubtCount: 2 },
    ]);
  });
});
