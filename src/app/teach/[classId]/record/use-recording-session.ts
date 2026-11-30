import { useRouter } from "next/navigation";
import { useEffect, useReducer, useRef, useState, useSyncExternalStore } from "react";
import { z } from "zod";
import { callApi, jsonPost } from "@/app/call-api";
import { createSpeechDetector, pickRecorderMimeType, SPEECH_DETECTION } from "@/app/_shared/audio-capture";
import { QUIET_RECORDING_WARNING_MS, RECORDING_CHUNK_MS } from "@/contracts/enums";
import { EndLectureResponse, LectureResponse, type Lecture } from "@/contracts/lectures";
import { LectureCoverage, RetranscribeResponse } from "@/contracts/teacher";
import { useMessages } from "@/i18n/i18n-provider";
import type { Messages } from "@/i18n/messages";
import { startChunkedRecorder, type ChunkedRecorder, type Interruption, type RecordedChunk } from "./chunked-recorder";
import { startLevelMeter } from "./level-meter";
import { openPendingChunkStore, type PendingChunk } from "./pending-chunks";
import { INITIAL_RECORDING_STATE, liveLinesOf, recordingReducer } from "./recording-state";
import { holdScreenWakeLock } from "./screen-wake-lock";
import { sendChunk, uploadOutcomeOf } from "./send-chunk";
import { createUploadQueue, devicePartsOf, isStalled, type UploadQueue } from "./upload-queue";
import { useResends } from "./use-resends";

const ELAPSED_REFRESH_MS = 250;

/** The browser side of one recording: the microphone, the recorder and the uploads it feeds. */
type Capture = {
  lectureId: string;
  stream: MediaStream;
  audioContext: AudioContext;
  recorder: ChunkedRecorder;
  queue: UploadQueue<PendingChunk>;
  stopping: boolean;
  sealed: boolean;
  finishedWithoutMissing: boolean;
};

function subscribeToNothing() {
  return () => {};
}

function canRecordAudio(): boolean {
  return typeof MediaRecorder !== "undefined" && typeof navigator.mediaDevices?.getUserMedia === "function";
}

function microphoneErrorMessage(copy: Messages["record"], error: unknown): string {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return copy.microphoneBlocked;
  if (name === "NotFoundError") return copy.microphoneMissing;
  return copy.microphoneFailed;
}

function releaseMicrophone(stream: MediaStream, audioContext: AudioContext) {
  for (const track of stream.getTracks()) track.stop();
  void audioContext.close().catch(() => undefined);
}

function endAbandonedLecture(lectureId: string) {
  void callApi(`/api/lectures/${lectureId}/end`, { ...jsonPost({ recordedParts: 0 }), keepalive: true }, LectureResponse);
}

function sealRecording(capture: Capture) {
  return callApi(
    `/api/lectures/${capture.lectureId}/end`,
    jsonPost({ recordedParts: capture.recorder.recordedParts() }),
    EndLectureResponse,
  );
}

function pendingChunkOf(lecture: Lecture, chunk: RecordedChunk): PendingChunk {
  return { ...chunk, lectureId: lecture.id, classId: lecture.classId, topic: lecture.topic, savedAt: Date.now() };
}

export function useRecordingSession(classId: string) {
  const { record: copy } = useMessages();
  const router = useRouter();
  const canRecord = useSyncExternalStore(subscribeToNothing, canRecordAudio, () => true);
  const [pendingStore] = useState(openPendingChunkStore);
  const [state, dispatch] = useReducer(recordingReducer, INITIAL_RECORDING_STATE);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [quiet, setQuiet] = useState(false);
  const captureRef = useRef<Capture | null>(null);
  const startAttemptRef = useRef(0);
  const { resends, retryRefused: retryResend, leaveOutRefused: leaveOutResend } = useResends(classId, pendingStore);

  const isRecording = state.phase === "recording";
  const holdsMicrophone = state.phase === "recording" || state.phase === "processing";
  const uploads = state.phase === "idle" ? [] : state.recording.uploads;
  const deviceParts = devicePartsOf(uploads);
  const uploadsPaused = uploads.some((upload) => upload.state.kind === "paused");
  const guardsUnload = holdsMicrophone || deviceParts.sending > 0;
  const canFinishWithoutMissing =
    state.phase === "processing" && !state.ending && !state.error && uploads.some((upload) => isStalled(upload.state));

  useEffect(() => {
    if (!isRecording) return;
    const interval = setInterval(() => setElapsedMs(captureRef.current?.recorder.elapsedMs() ?? 0), ELAPSED_REFRESH_MS);
    return () => clearInterval(interval);
  }, [isRecording]);

  useEffect(() => {
    const capture = captureRef.current;
    if (!isRecording || !capture) return;
    const detector = createSpeechDetector(SPEECH_DETECTION);
    return startLevelMeter(capture.audioContext, capture.stream, (level) => {
      const now = performance.now();
      detector.observe(level, now);
      setQuiet(detector.quietForMs(now) >= QUIET_RECORDING_WARNING_MS);
    });
  }, [isRecording]);

  useEffect(() => {
    if (!holdsMicrophone) return;
    const root = document.documentElement;
    root.dataset.recording = "";
    const releaseWakeLock = holdScreenWakeLock();
    return () => {
      releaseWakeLock();
      delete root.dataset.recording;
    };
  }, [holdsMicrophone]);

  useEffect(() => {
    if (!guardsUnload) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [guardsUnload]);

  useEffect(
    () => () => {
      startAttemptRef.current++;
      const capture = captureRef.current;
      if (!capture) return;
      void capture.recorder.stop();
      releaseMicrophone(capture.stream, capture.audioContext);
    },
    [],
  );

  async function start(topic: string) {
    if (state.phase !== "idle" && state.phase !== "done") return;
    dispatch({ type: "start_requested" });
    const attempt = ++startAttemptRef.current;
    const isAbandoned = () => startAttemptRef.current !== attempt;
    const audioContext = new AudioContext();
    void navigator.storage?.persist?.().catch(() => false);

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (error) {
      void audioContext.close().catch(() => undefined);
      if (!isAbandoned()) dispatch({ type: "start_failed", message: microphoneErrorMessage(copy, error) });
      return;
    }
    if (isAbandoned()) {
      releaseMicrophone(stream, audioContext);
      return;
    }

    const started = await callApi(`/api/classes/${classId}/lectures`, jsonPost({ topic }), LectureResponse);
    if (isAbandoned()) {
      releaseMicrophone(stream, audioContext);
      if (started.ok) endAbandonedLecture(started.data.lecture.id);
      return;
    }
    if (!started.ok) {
      releaseMicrophone(stream, audioContext);
      dispatch({ type: "start_failed", message: started.failure.message });
      return;
    }

    const lecture = started.data.lecture;
    const queue = createUploadQueue<PendingChunk>({
      upload: async (chunk) => {
        const sent = await sendChunk(chunk);
        if (sent.ok) {
          dispatch({ type: "chunk_transcribed", lectureId: lecture.id, position: chunk.position, lines: sent.data.lines });
          const capture = captureRef.current;
          if (capture?.lectureId === lecture.id && capture.sealed) void readCoverage(capture);
        }
        return uploadOutcomeOf(sent);
      },
      onChange: (lectureUploads) => dispatch({ type: "uploads_changed", lectureId: lecture.id, uploads: lectureUploads }),
      store: pendingStore,
    });
    let recorder: ChunkedRecorder;
    try {
      recorder = startChunkedRecorder({
        stream,
        mimeType: pickRecorderMimeType((mimeType) => MediaRecorder.isTypeSupported(mimeType)),
        chunkMs: RECORDING_CHUNK_MS,
        onChunk: (chunk) => queue.add(pendingChunkOf(lecture, chunk)),
        onInterrupted: (interruption) => void finishCapture(interruption),
      });
    } catch {
      releaseMicrophone(stream, audioContext);
      dispatch({ type: "start_failed", message: copy.recorderUnsupported });
      return;
    }

    captureRef.current = {
      lectureId: lecture.id,
      stream,
      audioContext,
      recorder,
      queue,
      stopping: false,
      sealed: false,
      finishedWithoutMissing: false,
    };
    setElapsedMs(0);
    setQuiet(false);
    dispatch({ type: "started", lecture });
  }

  /** Stops the microphone and recorder, waits for this device's uploads, then seals the recording on the server. */
  async function finishCapture(interruption: Interruption | null) {
    const capture = captureRef.current;
    if (!capture || capture.stopping) return;
    capture.stopping = true;
    startAttemptRef.current++;
    dispatch({ type: "stop_requested", interruption });
    await capture.recorder.stop();
    setElapsedMs(capture.recorder.elapsedMs());
    releaseMicrophone(capture.stream, capture.audioContext);
    await capture.queue.settled();
    if (capture.finishedWithoutMissing) return;
    await end(capture);
  }

  function finishWithoutMissing() {
    const capture = captureRef.current;
    if (!capture || !canFinishWithoutMissing) return;
    capture.finishedWithoutMissing = true;
    capture.queue.setAsideStalled();
    void end(capture);
  }

  async function end(capture: Capture) {
    dispatch({ type: "end_requested" });
    const ended = await sealRecording(capture);
    if (!ended.ok) {
      dispatch({ type: "end_failed", message: ended.failure.message });
      return;
    }
    capture.sealed = true;
    dispatch({ type: "ended", coverage: ended.data.coverage });
  }

  /** A part that arrives after the seal changes the server's coverage; sealing again is harmless and returns it. */
  async function readCoverage(capture: Capture) {
    const read = await sealRecording(capture);
    if (read.ok) dispatch({ type: "coverage_read", coverage: read.data.coverage });
  }

  function retryEnd() {
    const capture = captureRef.current;
    if (state.phase === "processing" && state.error && capture) void end(capture);
  }

  async function share(acceptGaps: boolean): Promise<boolean> {
    if (state.phase !== "review") return false;
    const shared = await callApi(
      `/api/lectures/${state.recording.lecture.id}/publish`,
      jsonPost({ acceptGaps }),
      LectureResponse,
    );
    if (!shared.ok) {
      dispatch({ type: "review_failed", message: shared.failure.message });
      return false;
    }
    await captureRef.current?.queue.leaveOutRejected();
    dispatch({ type: "shared" });
    router.refresh();
    return true;
  }

  async function retryCaptions(): Promise<boolean> {
    if (state.phase !== "review") return false;
    const lectureId = state.recording.lecture.id;
    const retried = await callApi(`/api/lectures/${lectureId}/retranscribe`, { method: "POST" }, RetranscribeResponse);
    if (!retried.ok) {
      dispatch({ type: "review_failed", message: retried.failure.message });
      return false;
    }
    dispatch({ type: "coverage_read", coverage: retried.data.coverage });
    return true;
  }

  function retryRefusedParts() {
    if (state.phase === "review") captureRef.current?.queue.retryRejected();
  }

  async function leaveOutRefusedParts() {
    if (state.phase === "review") await captureRef.current?.queue.leaveOutRejected();
  }

  function saveDraft() {
    dispatch({ type: "saved_as_draft" });
  }

  async function discard(): Promise<boolean> {
    if (state.phase !== "review") return false;
    const lectureId = state.recording.lecture.id;
    const discarded = await callApi(`/api/lectures/${lectureId}`, { method: "DELETE" }, z.null());
    if (!discarded.ok) {
      dispatch({ type: "review_failed", message: discarded.failure.message });
      return false;
    }
    await pendingStore
      ?.removeForLecture(lectureId)
      .catch((error: unknown) => console.warn("[recorder] couldn't forget a discarded lecture's chunks", error));
    captureRef.current = null;
    setElapsedMs(0);
    dispatch({ type: "discarded" });
    router.refresh();
    return true;
  }

  function reset() {
    captureRef.current = null;
    setElapsedMs(0);
    dispatch({ type: "reset" });
  }

  return {
    state,
    canRecord,
    elapsedMs,
    quiet: isRecording && quiet,
    liveLines: liveLinesOf(state),
    deviceParts,
    uploadsPaused,
    canFinishWithoutMissing,
    resends,
    retryResend,
    leaveOutResend,
    start,
    stop: () => finishCapture(null),
    finishWithoutMissing,
    retryEnd,
    share,
    retryCaptions,
    retryRefusedParts,
    leaveOutRefusedParts,
    saveDraft,
    discard,
    reset,
  };
}
