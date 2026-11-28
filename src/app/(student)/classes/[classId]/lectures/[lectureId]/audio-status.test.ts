import { describe, expect, it } from "vitest";
import { nextAudioStatus } from "./audio-status";

describe("nextAudioStatus", () => {
  it("buffers when the audio waits for data while the student wants to play", () => {
    expect(nextAudioStatus("ready", "waiting", true)).toBe("buffering");
  });

  it("ignores waiting while paused, so a paused player never shows a spinner", () => {
    expect(nextAudioStatus("ready", "waiting", false)).toBe("ready");
  });

  it("stops buffering once audio flows", () => {
    expect(nextAudioStatus("buffering", "flowing", true)).toBe("ready");
  });

  it("stops buffering when the student pauses", () => {
    expect(nextAudioStatus("buffering", "paused", false)).toBe("ready");
  });

  it("fails on an error, even mid-buffer", () => {
    expect(nextAudioStatus("buffering", "failed", true)).toBe("failed");
  });

  it("stays failed through the pause that follows the error", () => {
    expect(nextAudioStatus("failed", "paused", false)).toBe("failed");
  });

  it("stays failed when a paused element reports waiting", () => {
    expect(nextAudioStatus("failed", "waiting", false)).toBe("failed");
  });

  it("buffers again when the student retries a failed chunk", () => {
    expect(nextAudioStatus("failed", "waiting", true)).toBe("buffering");
  });

  it("recovers from a failure once audio flows again", () => {
    expect(nextAudioStatus("failed", "flowing", false)).toBe("ready");
  });
});
