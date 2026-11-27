import { describe, expect, it } from "vitest";
import { playlistStartIndex } from "./playlist";

describe("playlistStartIndex", () => {
  const segments = [
    { id: "segment-0", startMs: 0 },
    { id: "segment-1", startMs: 30_000 },
    { id: "segment-2", startMs: 60_000 },
  ];

  it("starts at the referenced segment", () => {
    expect(playlistStartIndex(segments, { segmentId: "segment-1", startMs: 30_000 })).toBe(1);
  });

  it("starts at the next segment when the referenced one was deleted", () => {
    expect(playlistStartIndex(segments, { segmentId: "deleted", startMs: 45_000 })).toBe(2);
  });

  it("finds nothing to play when the reference is past every remaining segment", () => {
    expect(playlistStartIndex(segments, { segmentId: "deleted", startMs: 90_000 })).toBe(-1);
  });
});
