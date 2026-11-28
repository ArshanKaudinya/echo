"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { RECORDING_CHUNK_MS } from "@/contracts/enums";
import { LectureResponse, LectureTopic, type Lecture } from "@/contracts/lectures";
import { UploadSegmentResponse } from "@/contracts/segments";
import { card, primaryButton, secondaryButton, textInput } from "@/components/styles";
import { callApi, jsonPost } from "@/app/call-api";
import { formatClock } from "../../format";
import { startChunkedRecorder, type ChunkedRecorder, type RecordedChunk } from "./chunked-recorder";
import { startLevelMeter } from "./level-meter";
import { pickRecorderMimeType } from "../audio-capture";
import { holdScreenWakeLock } from "./screen-wake-lock";
import {
  createUploadQueue,
  isRetryableStatus,
  isSettled,
  type ChunkUpload,
  type ChunkUploadState,
  type UploadOutcome,
  type UploadQueue,
} from "./upload-queue";

const LEVEL_METER_BARS = 24;
const SILENT_LEVELS: readonly number[] = Array.from({ length: LEVEL_METER_BARS }, () => 0);
const ELAPSED_REFRESH_MS = 250;

type Phase =
  | { kind: "setup"; error: string | null }
  | { kind: "starting" }
  | { kind: "recording"; lecture: Lecture; paused: boolean }
  | { kind: "finishing"; lecture: Lecture; error: string | null };

type Session = {
  lecture: Lecture;
  stream: MediaStream;
  audioContext: AudioContext;
  recorder: ChunkedRecorder;
  queue: UploadQueue<RecordedChunk>;
  stopLevelMeter: (() => void) | null;
  releaseWakeLock: (() => void) | null;
};

function subscribeToNothing() {
  return () => {};
}

function canRecordAudio(): boolean {
  return typeof MediaRecorder !== "undefined" && typeof navigator.mediaDevices?.getUserMedia === "function";
}

function microphoneErrorMessage(error: unknown): string {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") {
    return "Echo needs your microphone to record. Allow microphone access for this site in your browser settings, then tap Start class again.";
  }
  if (name === "NotFoundError") return "No microphone was found on this device.";
  return "Couldn't start the microphone. Close other apps using it and try again.";
}

function stopLiveFeedback(session: Session) {
  session.stopLevelMeter?.();
  session.releaseWakeLock?.();
  session.stopLevelMeter = null;
  session.releaseWakeLock = null;
}

function releaseMicrophone(session: Session) {
  session.stopLevelMeter?.();
  session.stopLevelMeter = null;
  for (const track of session.stream.getTracks()) track.stop();
  void session.audioContext.close().catch(() => undefined);
}

function uploadChunkTo(lectureId: string) {
  return async (chunk: RecordedChunk): Promise<UploadOutcome> => {
    const form = new FormData();
    form.set("audio", chunk.audio, `chunk-${chunk.position}`);
    form.set("position", String(chunk.position));
    form.set("startMs", String(chunk.startMs));
    form.set("endMs", String(chunk.endMs));
    const result = await callApi(`/api/lectures/${lectureId}/segments`, { method: "POST", body: form }, UploadSegmentResponse);
    return result.ok
      ? { ok: true, transcription: result.data.transcription }
      : { ok: false, retryable: isRetryableStatus(result.failure.status), message: result.failure.message };
  };
}

export function Recorder({ classId }: { classId: string }) {
  const router = useRouter();
  const canRecord = useSyncExternalStore(subscribeToNothing, canRecordAudio, () => true);
  const [phase, setPhase] = useState<Phase>({ kind: "setup", error: null });
  const [uploads, setUploads] = useState<readonly ChunkUpload[]>([]);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [levels, setLevels] = useState<readonly number[]>(SILENT_LEVELS);
  const [recordingProblem, setRecordingProblem] = useState<string | null>(null);
  const sessionRef = useRef<Session | null>(null);

  const isRecording = phase.kind === "recording" && !phase.paused;
  const hasUnsavedWork = phase.kind === "recording" || phase.kind === "finishing";

  useEffect(() => {
    if (!isRecording) return;
    const interval = setInterval(() => setElapsedMs(sessionRef.current?.recorder.elapsedMs() ?? 0), ELAPSED_REFRESH_MS);
    return () => clearInterval(interval);
  }, [isRecording]);

  useEffect(() => {
    if (!hasUnsavedWork) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [hasUnsavedWork]);

  useEffect(
    () => () => {
      const session = sessionRef.current;
      if (!session) return;
      void session.recorder.stop();
      stopLiveFeedback(session);
      releaseMicrophone(session);
    },
    [],
  );

  function showLiveFeedback(session: Session) {
    session.stopLevelMeter = startLevelMeter(session.audioContext, session.stream, (level) =>
      setLevels((previous) => [...previous.slice(1), level]),
    );
    session.releaseWakeLock = holdScreenWakeLock();
  }

  function hideLiveFeedback(session: Session) {
    stopLiveFeedback(session);
    setLevels(SILENT_LEVELS);
  }

  async function start(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const topic = String(new FormData(event.currentTarget).get("topic") ?? "");
    const audioContext = new AudioContext();
    setPhase({ kind: "starting" });

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (error) {
      void audioContext.close().catch(() => undefined);
      setPhase({ kind: "setup", error: microphoneErrorMessage(error) });
      return;
    }

    const started = await callApi(`/api/classes/${classId}/lectures`, jsonPost({ topic }), LectureResponse);
    if (!started.ok) {
      for (const track of stream.getTracks()) track.stop();
      void audioContext.close().catch(() => undefined);
      setPhase({ kind: "setup", error: started.failure.message });
      return;
    }

    const lecture = started.data.lecture;
    const queue = createUploadQueue({ upload: uploadChunkTo(lecture.id), onChange: setUploads });
    let recorder: ChunkedRecorder;
    try {
      recorder = startChunkedRecorder({
        stream,
        mimeType: pickRecorderMimeType((mimeType) => MediaRecorder.isTypeSupported(mimeType)),
        chunkMs: RECORDING_CHUNK_MS,
        onChunk: (chunk) => queue.add(chunk),
        onError: () => setRecordingProblem("Recording hit a problem. Tap End class to save what was recorded."),
      });
    } catch {
      for (const track of stream.getTracks()) track.stop();
      void audioContext.close().catch(() => undefined);
      setPhase({ kind: "setup", error: "This browser couldn't start recording. Try an up-to-date Chrome or Safari." });
      return;
    }

    for (const track of stream.getAudioTracks()) {
      track.addEventListener("ended", () =>
        setRecordingProblem("The microphone stopped, perhaps because another app took it. Tap End class to save what was recorded."),
      );
    }
    const session: Session = { lecture, stream, audioContext, recorder, queue, stopLevelMeter: null, releaseWakeLock: null };
    sessionRef.current = session;
    showLiveFeedback(session);
    setPhase({ kind: "recording", lecture, paused: false });
  }

  function pause() {
    const session = sessionRef.current;
    if (!session) return;
    session.recorder.pause();
    hideLiveFeedback(session);
    setElapsedMs(session.recorder.elapsedMs());
    setPhase({ kind: "recording", lecture: session.lecture, paused: true });
  }

  function resume() {
    const session = sessionRef.current;
    if (!session) return;
    session.recorder.resume();
    showLiveFeedback(session);
    setPhase({ kind: "recording", lecture: session.lecture, paused: false });
  }

  async function endClass() {
    const session = sessionRef.current;
    if (!session) return;
    setPhase({ kind: "finishing", lecture: session.lecture, error: null });
    await session.recorder.stop();
    setElapsedMs(session.recorder.elapsedMs());
    releaseMicrophone(session);
    setLevels(SILENT_LEVELS);
    await session.queue.settled();
    stopLiveFeedback(session);
    await markEnded(session.lecture);
  }

  async function markEnded(lecture: Lecture) {
    setPhase({ kind: "finishing", lecture, error: null });
    const ended = await callApi(`/api/lectures/${lecture.id}/end`, { method: "POST" }, LectureResponse);
    if (!ended.ok) {
      setPhase({ kind: "finishing", lecture, error: ended.failure.message });
      return;
    }
    sessionRef.current = null;
    router.push(`/classes/${classId}/lectures/${lecture.id}`);
  }

  if (!canRecord) {
    return (
      <p role="alert" className="rounded-xl bg-accent-soft px-4 py-3 text-danger">
        This browser can&apos;t record audio. Open Echo in an up-to-date Chrome or Safari, over https.
      </p>
    );
  }

  if (phase.kind === "setup" || phase.kind === "starting") {
    return (
      <form onSubmit={start} className={`${card} space-y-4`}>
        <div className="space-y-2">
          <label htmlFor="topic" className="block font-medium">
            Topic
          </label>
          <input
            id="topic"
            name="topic"
            required
            maxLength={LectureTopic.maxLength ?? undefined}
            placeholder="e.g. Le Chatelier's Principle"
            className={textInput}
          />
        </div>
        {phase.kind === "setup" && phase.error && (
          <p role="alert" className="rounded-xl bg-accent-soft px-4 py-3 text-danger">
            {phase.error}
          </p>
        )}
        <button type="submit" disabled={phase.kind === "starting"} className={`${primaryButton} w-full`}>
          {phase.kind === "starting" ? "Starting…" : "Start class"}
        </button>
      </form>
    );
  }

  const settledCount = uploads.filter((upload) => isSettled(upload.state)).length;

  return (
    <>
      <section aria-label="Recording" className={`${card} space-y-5 text-center`}>
        <p className="truncate font-serif text-lg font-semibold">{phase.lecture.topic}</p>
        <p className="font-mono text-5xl font-semibold tabular-nums" aria-label="Elapsed time">
          {formatClock(elapsedMs)}
        </p>
        <div aria-hidden="true" className="flex h-12 items-end justify-center gap-1">
          {levels.map((level, bar) => (
            <span
              key={bar}
              className={`w-1.5 rounded-full ${level > 0.02 ? "bg-accent" : "bg-line"}`}
              style={{ height: `${Math.max(8, Math.round(level * 100))}%` }}
            />
          ))}
        </div>
        <p className="text-sm text-ink-soft" role="status">
          {phase.kind === "finishing"
            ? `Saving recordings: ${settledCount} of ${uploads.length} done`
            : phase.paused
              ? "Paused"
              : "Recording"}
        </p>
        {recordingProblem && phase.kind === "recording" && (
          <p role="alert" className="rounded-xl bg-accent-soft px-4 py-3 text-danger">
            {recordingProblem}
          </p>
        )}
        {phase.kind === "recording" && (
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={phase.paused ? resume : pause} className={secondaryButton}>
              {phase.paused ? "Resume" : "Pause"}
            </button>
            <button type="button" onClick={endClass} className={primaryButton}>
              End class
            </button>
          </div>
        )}
        {phase.kind === "finishing" && phase.error && (
          <div className="space-y-3">
            <p role="alert" className="rounded-xl bg-accent-soft px-4 py-3 text-danger">
              {phase.error}
            </p>
            <button type="button" onClick={() => markEnded(phase.lecture)} className={`${primaryButton} w-full`}>
              Try again
            </button>
          </div>
        )}
      </section>

      {uploads.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-serif text-xl font-semibold">Recorded parts</h2>
          <ol className="space-y-2">
            {uploads.map((upload) => (
              <li
                key={upload.position}
                className="flex items-center justify-between gap-3 rounded-xl border border-line bg-paper-raised px-4 py-3"
              >
                <span className="font-mono text-sm tabular-nums">
                  {formatClock(upload.startMs)}–{formatClock(upload.endMs)}
                </span>
                <UploadStateLabel state={upload.state} />
              </li>
            ))}
          </ol>
        </section>
      )}
    </>
  );
}

function UploadStateLabel({ state }: { state: ChunkUploadState }) {
  switch (state.kind) {
    case "uploading":
      return <span className="text-sm text-ink-soft">Uploading…</span>;
    case "retrying":
      return (
        <span className="text-right text-sm text-danger" title={state.message}>
          Upload failed, retrying in {Math.round(state.retryInMs / 1000)}s
        </span>
      );
    case "uploaded":
      if (state.transcription === "transcribed") return <span className="text-sm font-medium">Transcribed</span>;
      if (state.transcription === "key_not_set") {
        return <span className="text-sm text-danger">Transcription key not set</span>;
      }
      return <span className="text-sm text-danger">Transcription failed</span>;
    case "rejected":
      return <span className="text-right text-sm text-danger">Not saved: {state.message}</span>;
  }
}
