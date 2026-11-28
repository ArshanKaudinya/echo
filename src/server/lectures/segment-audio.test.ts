import { describe, expect, it } from "vitest";
import { lectureIdFromAudioKey, segmentAudioKey } from "./segment-audio";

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
