import { describe, expect, it } from "vitest";
import type { Lecture } from "@/contracts/lectures";
import type { LectureCoverage } from "@/contracts/teacher";
import { INITIAL_RECORDING_STATE, liveLinesOf, recordingReducer, type RecordingState } from "./recording-state";

const lecture: Lecture = {
  id: "11111111-1111-4111-8111-111111111111",
  classId: "22222222-2222-4222-8222-222222222222",
  topic: "Nutrition in plants",
  status: "recording",
  startedAt: "2026-11-28T04:30:00.000Z",
  endedAt: null,
  publishedAt: null,
  glossaryBuiltAt: null,
  segmentCount: 0,
};

const recordingOfLecture = { lecture, uploads: [], transcribed: [] };

const threeOfFourParts: LectureCoverage = {
  expectedParts: 4,
  receivedParts: 3,
  captionedParts: 3,
  silentParts: 0,
  failedParts: 0,
  missingPositions: [2],
};

const reviewOfLecture: RecordingState = {
  phase: "review",
  recording: recordingOfLecture,
  interruption: null,
  coverage: threeOfFourParts,
  error: null,
};

describe("recordingReducer", () => {
  it("walks idle → recording → processing → review → done", () => {
    const events = [
      { type: "start_requested" },
      { type: "started", lecture },
      { type: "stop_requested", interruption: null },
      { type: "end_requested" },
      { type: "ended", coverage: threeOfFourParts },
      { type: "shared" },
    ] as const;

    const phases = events.reduce<{ state: RecordingState; phases: string[] }>(
      (walk, event) => {
        const state = recordingReducer(walk.state, event);
        return { state, phases: [...walk.phases, state.phase] };
      },
      { state: INITIAL_RECORDING_STATE, phases: [] },
    ).phases;

    expect(phases).toEqual(["idle", "recording", "processing", "processing", "review", "done"]);
  });

  it("carries an interruption from the stop through to review, with the server's coverage", () => {
    const recording: RecordingState = { phase: "recording", recording: recordingOfLecture };

    const stopped = recordingReducer(recording, { type: "stop_requested", interruption: "microphone_ended" });
    const reviewing = recordingReducer(stopped, { type: "ended", coverage: threeOfFourParts });

    expect(reviewing).toEqual({
      phase: "review",
      recording: recordingOfLecture,
      interruption: "microphone_ended",
      coverage: threeOfFourParts,
      error: null,
    });
  });

  it("returns to idle with the message when starting fails", () => {
    const starting: RecordingState = { phase: "idle", starting: true, error: null };

    expect(recordingReducer(starting, { type: "start_failed", message: "No microphone was found on this device." })).toEqual({
      phase: "idle",
      starting: false,
      error: "No microphone was found on this device.",
    });
  });

  it("ignores a second start while the first is still starting", () => {
    const starting: RecordingState = { phase: "idle", starting: true, error: null };

    expect(recordingReducer(starting, { type: "start_requested" })).toBe(starting);
  });

  it("starts a new recording straight from done", () => {
    const done: RecordingState = { phase: "done", recording: recordingOfLecture, outcome: "draft" };

    expect(recordingReducer(done, { type: "start_requested" })).toEqual({ phase: "idle", starting: true, error: null });
  });

  it("keeps processing with the error when ending fails, and clears it on retry", () => {
    const ending: RecordingState = {
      phase: "processing",
      recording: recordingOfLecture,
      interruption: null,
      ending: true,
      error: null,
    };

    const failed = recordingReducer(ending, { type: "end_failed", message: "Couldn't reach Echo." });
    const retried = recordingReducer(failed, { type: "end_requested" });

    expect(failed).toEqual({ ...ending, ending: false, error: "Couldn't reach Echo." });
    expect(retried).toEqual(ending);
  });

  it("stays in review with the server's message when sharing fails", () => {
    expect(recordingReducer(reviewOfLecture, { type: "review_failed", message: "Speech-to-text key not set." })).toEqual({
      ...reviewOfLecture,
      error: "Speech-to-text key not set.",
    });
  });

  it("takes fresh coverage from the server, clearing an earlier error", () => {
    const failedReview: RecordingState = { ...reviewOfLecture, error: "Couldn't reach Echo." };
    const allFour: LectureCoverage = { ...threeOfFourParts, receivedParts: 4, captionedParts: 4, missingPositions: [] };

    expect(recordingReducer(failedReview, { type: "coverage_read", coverage: allFour })).toEqual({
      ...reviewOfLecture,
      coverage: allFour,
    });
  });

  it("saves a draft without leaving the lecture behind", () => {
    expect(recordingReducer(reviewOfLecture, { type: "saved_as_draft" })).toEqual({
      phase: "done",
      recording: recordingOfLecture,
      outcome: "draft",
    });
  });

  it("goes back to idle after discarding from review", () => {
    expect(recordingReducer(reviewOfLecture, { type: "discarded" })).toEqual(INITIAL_RECORDING_STATE);
  });

  it("ignores stop while nothing is recording", () => {
    expect(recordingReducer(reviewOfLecture, { type: "stop_requested", interruption: "recorder_failed" })).toBe(reviewOfLecture);
  });

  it("orders transcribed lines by chunk position, whatever order they arrive in", () => {
    const recording: RecordingState = { phase: "recording", recording: recordingOfLecture };
    const second = { id: "33333333-3333-4333-8333-333333333333", startMs: 31_000, endMs: 34_000, text: "Leaves make food." };
    const first = { id: "44444444-4444-4444-8444-444444444444", startMs: 2_000, endMs: 5_000, text: "Plants need sunlight." };

    const afterSecond = recordingReducer(recording, { type: "chunk_transcribed", lectureId: lecture.id, position: 1, lines: [second] });
    const afterBoth = recordingReducer(afterSecond, { type: "chunk_transcribed", lectureId: lecture.id, position: 0, lines: [first] });

    expect(liveLinesOf(afterBoth)).toEqual([first, second]);
  });

  it("ignores uploads from a lecture that is no longer on screen", () => {
    const recording: RecordingState = { phase: "recording", recording: recordingOfLecture };
    const upload = { position: 0, startMs: 0, endMs: 30_000, state: { kind: "uploading", attempt: 1 } } as const;

    const next = recordingReducer(recording, {
      type: "uploads_changed",
      lectureId: "55555555-5555-4555-8555-555555555555",
      uploads: [upload],
    });

    expect(next).toBe(recording);
  });
});
