import { describe, expect, it } from "vitest";
import { checkSegmentAudio, lectureIdFromAudioKey, MAX_SEGMENT_AUDIO_BYTES, segmentAudioKey } from "./segment-audio";

const lectureId = "c1d2e3f4-a5b6-4c7d-8e9f-0a1b2c3d4e5f";

describe("segmentAudioKey", () => {
  it("zero-pads the position under the lecture's folder", () => {
    expect(segmentAudioKey(lectureId, 7, "webm")).toBe(`lectures/${lectureId}/0007.webm`);
    expect(segmentAudioKey(lectureId, 12345, "m4a")).toBe(`lectures/${lectureId}/12345.m4a`);
  });
});

describe("lectureIdFromAudioKey", () => {
  it("reads the lecture id back from a segment key", () => {
    expect(lectureIdFromAudioKey(`lectures/${lectureId}/0007.webm`)).toBe(lectureId);
  });

  it("rejects keys outside a lecture folder", () => {
    expect(lectureIdFromAudioKey("lectures/not-a-uuid/0007.webm")).toBeNull();
    expect(lectureIdFromAudioKey(`other/${lectureId}/0007.webm`)).toBeNull();
    expect(lectureIdFromAudioKey(`lectures/${lectureId}/nested/0007.webm`)).toBeNull();
    expect(lectureIdFromAudioKey(`lectures/${lectureId}`)).toBeNull();
  });
});

describe("checkSegmentAudio", () => {
  it("accepts recorder mime types with codec parameters", () => {
    expect(checkSegmentAudio({ type: "audio/webm;codecs=opus", size: 1000 })).toEqual({
      ok: true,
      contentType: "audio/webm",
      extension: "webm",
    });
    expect(checkSegmentAudio({ type: "audio/mp4", size: 1000 })).toEqual({
      ok: true,
      contentType: "audio/mp4",
      extension: "m4a",
    });
  });

  it("rejects non-audio, empty and oversized files", () => {
    expect(checkSegmentAudio({ type: "text/plain", size: 1000 })).toEqual({ ok: false, problem: "not_audio" });
    expect(checkSegmentAudio({ type: "", size: 1000 })).toEqual({ ok: false, problem: "not_audio" });
    expect(checkSegmentAudio({ type: "audio/webm", size: 0 })).toEqual({ ok: false, problem: "empty" });
    expect(checkSegmentAudio({ type: "audio/webm", size: MAX_SEGMENT_AUDIO_BYTES + 1 })).toEqual({
      ok: false,
      problem: "too_large",
    });
  });
});
