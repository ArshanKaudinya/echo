import { describe, expect, it } from "vitest";
import { clipStart, reachedClipEnd } from "./clip-range";

const audio = [
  { segmentId: "s0", startMs: 0, endMs: 30_000, audioUrl: "/a/0" },
  { segmentId: "s1", startMs: 30_000, endMs: 60_000, audioUrl: "/a/1" },
];

describe("clipStart", () => {
  it("finds the file holding the start and the offset into it", () => {
    expect(clipStart(audio, 42_500)).toEqual({
      chunkIndex: 1,
      offsetSeconds: 12.5,
    });
  });

  it("starts a clip at a file boundary in the later file", () => {
    expect(clipStart(audio, 30_000)).toEqual({
      chunkIndex: 1,
      offsetSeconds: 0,
    });
  });

  it("has nothing to play past the end of the recording", () => {
    expect(clipStart(audio, 60_000)).toBeNull();
  });

  it("has nothing to play when no audio is stored", () => {
    expect(clipStart([], 0)).toBeNull();
  });
});

describe("reachedClipEnd", () => {
  it("measures playback on the lecture's timeline, not the file's", () => {
    const secondFile = {
      segmentId: "s1",
      startMs: 30_000,
      endMs: 60_000,
      audioUrl: "/a/1",
    };

    expect(reachedClipEnd(secondFile, 4.9, 35_000)).toBe(false);
    expect(reachedClipEnd(secondFile, 5, 35_000)).toBe(true);
  });
});
