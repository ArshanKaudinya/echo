import { describe, expect, it } from "vitest";
import { createSpeechDetector, levelOf, pickRecorderMimeType } from "./audio-capture";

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

describe("createSpeechDetector", () => {
  const thresholds = { speechLevel: 0.1, minSpeechMs: 150 };

  it("has heard nothing in silence, and counts the quiet from the first reading", () => {
    const detector = createSpeechDetector(thresholds);
    detector.observe(0.01, 1_000);
    detector.observe(0.02, 7_000);

    expect(detector.heardSpeech()).toBe(false);
    expect(detector.quietForMs(7_000)).toBe(6_000);
  });

  it("ignores a loud moment shorter than the minimum, like a tap on the phone", () => {
    const detector = createSpeechDetector(thresholds);
    detector.observe(0.6, 1_000);
    detector.observe(0.6, 1_100);
    detector.observe(0.01, 1_120);

    expect(detector.heardSpeech()).toBe(false);
  });

  it("hears speech held for the minimum, and measures quiet from its end", () => {
    const detector = createSpeechDetector(thresholds);
    detector.observe(0.3, 1_000);
    detector.observe(0.3, 1_200);
    detector.observe(0.01, 1_300);

    expect(detector.heardSpeech()).toBe(true);
    expect(detector.quietForMs(11_200)).toBe(10_000);
  });
});
