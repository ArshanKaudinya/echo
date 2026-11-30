import { describe, expect, it } from "vitest";
import { keyMomentClip, type KeyMoment } from "./moments";

const light: KeyMoment = {
  id: "5b0e7c1e-3333-4a5b-9c3d-000000000001",
  atMs: 30_000,
  title: "What leaves need",
};

describe("keyMomentClip", () => {
  it("ends where the next titled moment starts when that comes within a minute", () => {
    const chlorophyll = {
      id: "5b0e7c1e-3333-4a5b-9c3d-000000000002",
      atMs: 50_000,
      title: "Chlorophyll",
    };

    expect(keyMomentClip(light, [light, chlorophyll])).toEqual({
      startMs: 30_000,
      endMs: 50_000,
    });
  });

  it("ends a minute in when the next titled moment is further away, or there is none", () => {
    const stomata = {
      id: "5b0e7c1e-3333-4a5b-9c3d-000000000003",
      atMs: 400_000,
      title: "Stomata",
    };

    expect(keyMomentClip(light, [light, stomata])).toEqual({
      startMs: 30_000,
      endMs: 90_000,
    });
    expect(keyMomentClip(stomata, [light, stomata])).toEqual({
      startMs: 400_000,
      endMs: 460_000,
    });
  });

  it("runs past a moment still untitled, because students never see it, so the teacher hears what students will", () => {
    const markedWhileRecording = {
      id: "5b0e7c1e-3333-4a5b-9c3d-000000000004",
      atMs: 35_000,
      title: null,
    };

    expect(keyMomentClip(light, [light, markedWhileRecording])).toEqual({
      startMs: 30_000,
      endMs: 90_000,
    });
  });

  it("gives an untitled moment its own clip, a minute at most", () => {
    const markedWhileRecording = {
      id: "5b0e7c1e-3333-4a5b-9c3d-000000000004",
      atMs: 10_000,
      title: null,
    };

    expect(keyMomentClip(markedWhileRecording, [markedWhileRecording, light])).toEqual({
      startMs: 10_000,
      endMs: 30_000,
    });
  });

  it("skips a later moment marked at the same instant", () => {
    const sunlight = {
      id: "5b0e7c1e-3333-4a5b-9c3d-000000000005",
      atMs: 30_000,
      title: "Sunlight",
    };

    expect(keyMomentClip(light, [light, sunlight])).toEqual({
      startMs: 30_000,
      endMs: 90_000,
    });
  });
});
