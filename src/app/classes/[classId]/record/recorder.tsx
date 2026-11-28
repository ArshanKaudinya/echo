"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { QUIET_RECORDING_WARNING_MS, RECORDING_CHUNK_MS } from "@/contracts/enums";
import { LectureResponse, LectureTopic, type Lecture } from "@/contracts/lectures";
import { UploadSegmentResponse } from "@/contracts/segments";
import { card, primaryButton, secondaryButton, textInput } from "@/components/styles";
import { callApi, jsonPost } from "@/app/call-api";
import { formatClock } from "@/app/_shared/format";
import { createSpeechDetector, pickRecorderMimeType, SPEECH_DETECTION } from "@/app/_shared/audio-capture";
import { startChunkedRecorder, type ChunkedRecorder, type RecordedChunk } from "@/app/teach/[classId]/record/chunked-recorder";
import { startLevelMeter } from "@/app/teach/[classId]/record/level-meter";
import { openPendingChunkStore, type PendingChunk } from "@/app/teach/[classId]/record/pending-chunks";
import { holdScreenWakeLock } from "@/app/teach/[classId]/record/screen-wake-lock";
import {
  createUploadQueue,
  isRetryableStatus,
  isSettled,
  isStalled,
  type ChunkUpload,
  type ChunkUploadState,
  type UploadOutcome,
  type UploadQueue,
} from "@/app/teach/[classId]/record/upload-queue";

const LEVEL_METER_BARS = 24;
const SILENT_LEVELS: readonly number[] = Array.from({ length: LEVEL_METER_BARS }, () => 0);
const ELAPSED_REFRESH_MS = 250;
/** Over two minutes of 64 kbps audio on a slow connection; a stuck upload is abandoned and retried after this. */
const UPLOAD_TIMEOUT_MS = 75_000;

/** What happens once the server has marked the lecture ended. */
type AfterEnding = "open_review" | "stay";

type Phase =
  | { kind: "setup"; error: string | null }
  | { kind: "starting" }
  | { kind: "recording"; lecture: Lecture; paused: boolean }
  | { kind: "finishing"; lecture: Lecture; endFailure: { message: string; then: AfterEnding } | null }
  | { kind: "ended"; lecture: Lecture };

type Session = {
  lecture: Lecture;
  stream: MediaStream;
  audioContext: AudioContext;
  recorder: ChunkedRecorder;
  queue: UploadQueue<PendingChunk>;
  finishedWithoutLastParts: boolean;
};

/** Chunks a previous visit recorded for one lecture but never sent. */
type Resend = { lectureId: string; topic: string; total: number; uploads: readonly ChunkUpload[] };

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

function releaseMicrophone(session: Session) {
  for (const track of session.stream.getTracks()) track.stop();
  void session.audioContext.close().catch(() => undefined);
}

function pendingChunkOf(lecture: Lecture, chunk: RecordedChunk): PendingChunk {
  return { ...chunk, lectureId: lecture.id, classId: lecture.classId, topic: lecture.topic, savedAt: Date.now() };
}

async function uploadChunk(chunk: PendingChunk): Promise<UploadOutcome> {
  const form = new FormData();
  form.set("audio", chunk.audio, `chunk-${chunk.position}`);
  form.set("position", String(chunk.position));
  form.set("startMs", String(chunk.startMs));
  form.set("endMs", String(chunk.endMs));
  const result = await callApi(
    `/api/lectures/${chunk.lectureId}/segments`,
    { method: "POST", body: form, signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS) },
    UploadSegmentResponse,
  );
  return result.ok
    ? { ok: true, transcription: result.data.transcription }
    : { ok: false, retryable: isRetryableStatus(result.failure.status), message: result.failure.message };
}

function groupByLecture(chunks: readonly PendingChunk[]): Map<string, PendingChunk[]> {
  const byLecture = new Map<string, PendingChunk[]>();
  for (const chunk of chunks) byLecture.set(chunk.lectureId, [...(byLecture.get(chunk.lectureId) ?? []), chunk]);
  return byLecture;
}

function reviewHref(lecture: Pick<Lecture, "id" | "classId">): string {
  return `/classes/${lecture.classId}/lectures/${lecture.id}`;
}

function recordedParts(count: number): string {
  return `${count} recorded ${count === 1 ? "part" : "parts"}`;
}

export function Recorder({ classId }: { classId: string }) {
  const router = useRouter();
  const canRecord = useSyncExternalStore(subscribeToNothing, canRecordAudio, () => true);
  const [pendingStore] = useState(openPendingChunkStore);
  const [phase, setPhase] = useState<Phase>({ kind: "setup", error: null });
  const [uploads, setUploads] = useState<readonly ChunkUpload[]>([]);
  const [resends, setResends] = useState<readonly Resend[]>([]);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [levels, setLevels] = useState<readonly number[]>(SILENT_LEVELS);
  const [isQuiet, setIsQuiet] = useState(false);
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
    const session = sessionRef.current;
    if (!isRecording || !session) return;
    const detector = createSpeechDetector(SPEECH_DETECTION);
    return startLevelMeter(session.audioContext, session.stream, (level) => {
      const now = performance.now();
      detector.observe(level, now);
      setLevels((previous) => [...previous.slice(1), level]);
      setIsQuiet(detector.quietForMs(now) >= QUIET_RECORDING_WARNING_MS);
    });
  }, [isRecording]);

  useEffect(() => {
    if (!hasUnsavedWork) return;
    return holdScreenWakeLock();
  }, [hasUnsavedWork]);

  useEffect(() => {
    if (!hasUnsavedWork) return;
    const root = document.documentElement;
    root.dataset.recording = "";
    return () => {
      delete root.dataset.recording;
    };
  }, [hasUnsavedWork]);

  useEffect(() => {
    if (!hasUnsavedWork) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [hasUnsavedWork]);

  useEffect(() => {
    if (!pendingStore) return;
    let cancelled = false;
    pendingStore.listForClass(classId).then(
      (pending) => {
        if (cancelled) return;
        for (const [lectureId, chunks] of groupByLecture(pending)) {
          const showUploads = (lectureUploads: readonly ChunkUpload[]) =>
            setResends((previous) =>
              previous.map((resend) => (resend.lectureId === lectureId ? { ...resend, uploads: lectureUploads } : resend)),
            );
          setResends((previous) => [...previous, { lectureId, topic: chunks[0]!.topic, total: chunks.length, uploads: [] }]);
          const queue = createUploadQueue({ upload: uploadChunk, onChange: showUploads, store: pendingStore });
          for (const chunk of chunks) queue.add(chunk);
        }
      },
      (error: unknown) => console.warn("[recorder] couldn't read the recordings saved on this device", error),
    );
    return () => {
      cancelled = true;
    };
  }, [classId, pendingStore]);

  useEffect(
    () => () => {
      const session = sessionRef.current;
      if (!session) return;
      void session.recorder.stop();
      releaseMicrophone(session);
    },
    [],
  );

  async function start(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const topic = String(new FormData(event.currentTarget).get("topic") ?? "");
    const audioContext = new AudioContext();
    setPhase({ kind: "starting" });
    void navigator.storage?.persist?.().catch(() => false);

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
    const queue = createUploadQueue({ upload: uploadChunk, onChange: setUploads, store: pendingStore });
    let recorder: ChunkedRecorder;
    try {
      recorder = startChunkedRecorder({
        stream,
        mimeType: pickRecorderMimeType((mimeType) => MediaRecorder.isTypeSupported(mimeType)),
        chunkMs: RECORDING_CHUNK_MS,
        onChunk: (chunk) => queue.add(pendingChunkOf(lecture, chunk)),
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
    sessionRef.current = { lecture, stream, audioContext, recorder, queue, finishedWithoutLastParts: false };
    setPhase({ kind: "recording", lecture, paused: false });
  }

  function pause() {
    const session = sessionRef.current;
    if (!session) return;
    session.recorder.pause();
    setElapsedMs(session.recorder.elapsedMs());
    setLevels(SILENT_LEVELS);
    setIsQuiet(false);
    setPhase({ kind: "recording", lecture: session.lecture, paused: true });
  }

  function resume() {
    const session = sessionRef.current;
    if (!session) return;
    try {
      session.recorder.resume();
    } catch {
      setRecordingProblem("Couldn't resume recording, perhaps because another app took the microphone. Tap End class to save what was recorded.");
      return;
    }
    setPhase({ kind: "recording", lecture: session.lecture, paused: false });
  }

  async function endClass() {
    const session = sessionRef.current;
    if (!session) return;
    setPhase({ kind: "finishing", lecture: session.lecture, endFailure: null });
    await session.recorder.stop();
    setElapsedMs(session.recorder.elapsedMs());
    releaseMicrophone(session);
    setLevels(SILENT_LEVELS);
    await session.queue.settled();
    if (session.finishedWithoutLastParts) return;
    await markEnded(session.lecture, "open_review");
  }

  function finishWithoutLastParts() {
    const session = sessionRef.current;
    if (!session) return;
    session.finishedWithoutLastParts = true;
    void markEnded(session.lecture, "stay");
  }

  async function markEnded(lecture: Lecture, then: AfterEnding) {
    setPhase({ kind: "finishing", lecture, endFailure: null });
    const ended = await callApi(`/api/lectures/${lecture.id}/end`, { method: "POST" }, LectureResponse);
    if (!ended.ok) {
      setPhase({ kind: "finishing", lecture, endFailure: { message: ended.failure.message, then } });
      return;
    }
    if (then === "stay") {
      setPhase({ kind: "ended", lecture });
      return;
    }
    sessionRef.current = null;
    router.push(reviewHref(lecture));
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
      <>
        {resends.map((resend) => (
          <ResendNotice key={resend.lectureId} classId={classId} resend={resend} />
        ))}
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
      </>
    );
  }

  const settledCount = uploads.filter((upload) => isSettled(upload.state)).length;
  const unsentCount = uploads.length - settledCount;
  const canFinishWithoutLastParts =
    phase.kind === "finishing" && !phase.endFailure && uploads.some((upload) => isStalled(upload.state));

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

        {phase.kind === "recording" &&
          (recordingProblem ? (
            <p role="alert" className="rounded-xl bg-accent-soft px-4 py-3 text-danger">
              {recordingProblem}
            </p>
          ) : (
            <p className="text-sm text-ink-soft" role="status">
              {phase.paused ? "Paused" : "Recording"}
            </p>
          ))}
        {isRecording && isQuiet && !recordingProblem && (
          <p role="status" className="rounded-xl bg-accent-soft px-4 py-3 font-semibold">
            Move the phone closer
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

        {phase.kind === "finishing" && (
          <p className="text-sm text-ink-soft" role="status">
            Saving recordings: {settledCount} of {uploads.length} done
          </p>
        )}
        {canFinishWithoutLastParts && (
          <button type="button" onClick={finishWithoutLastParts} className={`${secondaryButton} w-full`}>
            Finish without the last part(s)
          </button>
        )}
        {phase.kind === "finishing" && phase.endFailure && (
          <div className="space-y-3">
            <p role="alert" className="rounded-xl bg-accent-soft px-4 py-3 text-danger">
              {phase.endFailure.message}
            </p>
            <button
              type="button"
              onClick={() => phase.endFailure && markEnded(phase.lecture, phase.endFailure.then)}
              className={`${primaryButton} w-full`}
            >
              Try again
            </button>
          </div>
        )}

        {phase.kind === "ended" && (
          <div className="space-y-3">
            <p role="status">
              {unsentCount === 0
                ? "Class ended. Every recorded part is saved."
                : `Class ended. Still sending ${recordedParts(unsentCount)}${
                    pendingStore ? "; if you leave, Echo sends them next time you open Record." : ". Keep this page open until they're sent."
                  }`}
            </p>
            <Link href={reviewHref(phase.lecture)} className={`${primaryButton} w-full`}>
              Review the lecture
            </Link>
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

function ResendNotice({ classId, resend }: { classId: string; resend: Resend }) {
  const done = resend.uploads.length === resend.total && resend.uploads.every((upload) => isSettled(upload.state));
  const refusals = resend.uploads.flatMap((upload) => (upload.state.kind === "rejected" ? [upload.state.message] : []));
  const sent = resend.total - refusals.length;

  return (
    <div role="status" className="space-y-2 rounded-xl bg-accent-soft px-4 py-3">
      {!done ? (
        <p>
          {recordedParts(resend.total)} of “{resend.topic}” {resend.total === 1 ? "wasn't" : "weren't"} sent. Sending{" "}
          {resend.total === 1 ? "it" : "them"} now…
        </p>
      ) : refusals.length === 0 ? (
        <p>
          Sent {recordedParts(sent)} of “{resend.topic}” that {sent === 1 ? "was" : "were"} left over.
        </p>
      ) : (
        <p>
          Sent {sent} of {recordedParts(resend.total)} of “{resend.topic}”. The rest couldn&apos;t be saved: {refusals[0]}
        </p>
      )}
      {done && (
        <Link href={reviewHref({ id: resend.lectureId, classId })} className="inline-flex min-h-11 items-center font-semibold text-accent underline">
          Review “{resend.topic}”
        </Link>
      )}
    </div>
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
