import { describe, expect, it } from "vitest";
import { levelOf, pickRecorderMimeType } from "./audio-capture";

describe("pickRecorderMimeType", () => {
  it("prefers webm with opus", () => {
    expect(pickRecorderMimeType(() => true)).toBe("audio/webm;codecs=opus");
  });

  it("falls back to mp4 for Safari", () => {
    expect(pickRecorderMimeType((mimeType) => mimeType === "audio/mp4")).toBe("audio/mp4");
  });

  it("leaves the choice to the browser when neither is supported", () => {
    expect(pickRecorderMimeType(() => false)).toBeUndefined();
  });
});

describe("levelOf", () => {
  it("is zero for silence", () => {
    expect(levelOf(new Uint8Array([128, 128, 128, 128]))).toBe(0);
  });

  it("grows with loudness and caps at one", () => {
    const quiet = levelOf(new Uint8Array([120, 136, 120, 136]));
    const loud = levelOf(new Uint8Array([0, 255, 0, 255]));

    expect(quiet).toBeGreaterThan(0);
    expect(quiet).toBeLessThan(1);
    expect(loud).toBe(1);
  });
});
