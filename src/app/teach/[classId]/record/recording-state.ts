import type { Lecture } from "@/contracts/lectures";
import type { TranscriptLine } from "@/contracts/lines";
import type { LectureCoverage } from "@/contracts/teacher";
import type { Interruption } from "./chunked-recorder";
import type { ChunkUpload } from "./upload-queue";

export type RecordingPhase = "idle" | "recording" | "processing" | "review" | "done";
export type DoneOutcome = "shared" | "draft";

type TranscribedChunk = { position: number; lines: readonly TranscriptLine[] };

/** One lecture from its first chunk on: what has been uploaded and what the server transcribed. */
export type LectureRecording = {
  lecture: Lecture;
  uploads: readonly ChunkUpload[];
  transcribed: readonly TranscribedChunk[];
};

/** `interruption` is set when recording stopped without the teacher pressing Stop. Review shows the server's coverage. */
export type RecordingState =
  | { phase: "idle"; starting: boolean; error: string | null }
  | { phase: "recording"; recording: LectureRecording }
  | {
      phase: "processing";
      recording: LectureRecording;
      interruption: Interruption | null;
      ending: boolean;
      error: string | null;
    }
  | {
      phase: "review";
      recording: LectureRecording;
      interruption: Interruption | null;
      coverage: LectureCoverage;
      error: string | null;
    }
  | { phase: "done"; recording: LectureRecording; outcome: DoneOutcome };

export type RecordingEvent =
  | { type: "start_requested" }
  | { type: "start_failed"; message: string }
  | { type: "started"; lecture: Lecture }
  | { type: "stop_requested"; interruption: Interruption | null }
  | { type: "end_requested" }
  | { type: "end_failed"; message: string }
  | { type: "ended"; coverage: LectureCoverage }
  | { type: "coverage_read"; coverage: LectureCoverage }
  | { type: "review_failed"; message: string }
  | { type: "shared" }
  | { type: "saved_as_draft" }
  | { type: "discarded" }
  | { type: "reset" }
  | { type: "uploads_changed"; lectureId: string; uploads: readonly ChunkUpload[] }
  | { type: "chunk_transcribed"; lectureId: string; position: number; lines: readonly TranscriptLine[] };

export const INITIAL_RECORDING_STATE: RecordingState = { phase: "idle", starting: false, error: null };

/** Events that don't apply to the current phase, or that belong to another lecture, leave the state unchanged. */
export function recordingReducer(state: RecordingState, event: RecordingEvent): RecordingState {
  switch (event.type) {
    case "start_requested":
      return (state.phase === "idle" && !state.starting) || state.phase === "done"
        ? { phase: "idle", starting: true, error: null }
        : state;
    case "start_failed":
      return state.phase === "idle" && state.starting ? { phase: "idle", starting: false, error: event.message } : state;
    case "started":
      return state.phase === "idle" && state.starting
        ? { phase: "recording", recording: { lecture: event.lecture, uploads: [], transcribed: [] } }
        : state;
    case "stop_requested":
      return state.phase === "recording"
        ? { phase: "processing", recording: state.recording, interruption: event.interruption, ending: false, error: null }
        : state;
    case "end_requested":
      return state.phase === "processing" ? { ...state, ending: true, error: null } : state;
    case "end_failed":
      return state.phase === "processing" ? { ...state, ending: false, error: event.message } : state;
    case "ended":
      return state.phase === "processing"
        ? {
            phase: "review",
            recording: state.recording,
            interruption: state.interruption,
            coverage: event.coverage,
            error: null,
          }
        : state;
    case "coverage_read":
      return state.phase === "review" ? { ...state, coverage: event.coverage, error: null } : state;
    case "review_failed":
      return state.phase === "review" ? { ...state, error: event.message } : state;
    case "shared":
      return state.phase === "review" ? { phase: "done", recording: state.recording, outcome: "shared" } : state;
    case "saved_as_draft":
      return state.phase === "review" ? { phase: "done", recording: state.recording, outcome: "draft" } : state;
    case "discarded":
      return state.phase === "review" ? INITIAL_RECORDING_STATE : state;
    case "reset":
      return state.phase === "done" ? INITIAL_RECORDING_STATE : state;
    case "uploads_changed":
      return updateRecording(state, event.lectureId, (recording) => ({ ...recording, uploads: event.uploads }));
    case "chunk_transcribed":
      return updateRecording(state, event.lectureId, (recording) => ({
        ...recording,
        transcribed: [
          ...recording.transcribed.filter((chunk) => chunk.position !== event.position),
          { position: event.position, lines: event.lines },
        ].sort((a, b) => a.position - b.position),
      }));
  }
}

function updateRecording(
  state: RecordingState,
  lectureId: string,
  update: (recording: LectureRecording) => LectureRecording,
): RecordingState {
  if (state.phase === "idle" || state.recording.lecture.id !== lectureId) return state;
  return { ...state, recording: update(state.recording) };
}

/** The transcript so far, in recording order whatever order the chunks finished uploading in. */
export function liveLinesOf(state: RecordingState): readonly TranscriptLine[] {
  return state.phase === "idle" ? [] : state.recording.transcribed.flatMap((chunk) => chunk.lines);
}
