import { describe, expect, it } from "vitest";
import { formatTimeRanges, hasGaps, recordingCoverageOf } from "./recording-coverage";

describe("recordingCoverageOf", () => {
  it("counts received and captioned parts out of everything recorded", () => {
    const coverage = recordingCoverageOf(
      [
        { position: 0, startMs: 0, endMs: 30_000, state: { kind: "uploaded", transcription: "transcribed" } },
        { position: 1, startMs: 30_000, endMs: 60_000, state: { kind: "uploaded", transcription: "failed" } },
        { position: 2, startMs: 60_000, endMs: 90_000, state: { kind: "uploaded", transcription: "key_not_set" } },
        { position: 3, startMs: 90_000, endMs: 100_000, state: { kind: "uploading", attempt: 1 } },
      ], 0);

    expect(coverage).toEqual({
      recorded: 4,
      received: 3,
      captioned: 1,
      sending: 1,
      refused: null,
      missing: [{ startMs: 90_000, endMs: 100_000 }],
    });
  });

  it("merges neighbouring missing parts into one stretch and keeps separate ones apart", () => {
    const coverage = recordingCoverageOf(
      [
        { position: 0, startMs: 0, endMs: 30_000, state: { kind: "rejected", message: "That recording is empty." } },
        { position: 1, startMs: 30_000, endMs: 60_000, state: { kind: "left_out" } },
        { position: 2, startMs: 60_000, endMs: 90_000, state: { kind: "uploaded", transcription: "transcribed" } },
        { position: 3, startMs: 90_000, endMs: 120_000, state: { kind: "paused" } },
      ], 0);

    expect(coverage.missing).toEqual([
      { startMs: 0, endMs: 60_000 },
      { startMs: 90_000, endMs: 120_000 },
    ]);
    expect(coverage.refused).toEqual({ count: 1, reason: "That recording is empty." });
    expect(formatTimeRanges(coverage.missing)).toBe("0:00–1:00, 1:30–2:00");
  });

  it("adds the parts Retry captions recovered to those captioned on upload", () => {
    const coverage = recordingCoverageOf(
      [
        { position: 0, startMs: 0, endMs: 30_000, state: { kind: "uploaded", transcription: "failed" } },
        { position: 1, startMs: 30_000, endMs: 50_000, state: { kind: "uploaded", transcription: "failed" } },
      ],
      2,
    );

    expect(coverage.captioned).toBe(2);
    expect(hasGaps(coverage)).toBe(false);
  });

  it("keeps counting parts that upload and transcribe after captions were retried", () => {
    const coverage = recordingCoverageOf(
      [
        { position: 0, startMs: 0, endMs: 30_000, state: { kind: "uploaded", transcription: "failed" } },
        { position: 1, startMs: 30_000, endMs: 60_000, state: { kind: "uploaded", transcription: "transcribed" } },
      ],
      1,
    );

    expect(coverage.captioned).toBe(2);
    expect(hasGaps(coverage)).toBe(false);
  });
});

describe("hasGaps", () => {
  it("is true when a part is missing even though every received part has captions", () => {
    const coverage = recordingCoverageOf(
      [
        { position: 0, startMs: 0, endMs: 30_000, state: { kind: "uploaded", transcription: "transcribed" } },
        { position: 1, startMs: 30_000, endMs: 40_000, state: { kind: "left_out" } },
      ], 0);

    expect(hasGaps(coverage)).toBe(true);
  });
});
