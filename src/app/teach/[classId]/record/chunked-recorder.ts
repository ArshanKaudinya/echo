import type { ChunkTiming } from "./upload-queue";

export type RecordedChunk = ChunkTiming & { audio: Blob };

/** Why recording stopped without the teacher pressing Stop. */
export type Interruption = "microphone_ended" | "recorder_failed";

export type ChunkedRecorder = {
  /** Resolves after every chunk still being finished has been handed to `onChunk`. */
  stop(): Promise<void>;
  elapsedMs(): number;
  /** Positions used so far, including chunks that came out empty and were never handed to `onChunk`. */
  recordedParts(): number;
};

const AUDIO_BITS_PER_SECOND = 64_000;

/**
 * Records `stream` as a series of standalone files: every `chunkMs` the current MediaRecorder is stopped and a fresh
 * one started, so each chunk plays on its own. A chunk takes its position once its recorder has started, so an empty
 * chunk leaves a gap the server can see. If the microphone ends or a recorder fails, `onInterrupted` is called once;
 * the caller decides when to stop.
 */
export function startChunkedRecorder({
  stream,
  mimeType,
  chunkMs,
  onChunk,
  onInterrupted,
}: {
  stream: MediaStream;
  mimeType: string | undefined;
  chunkMs: number;
  onChunk: (chunk: RecordedChunk) => void;
  onInterrupted: (interruption: Interruption) => void;
}): ChunkedRecorder {
  const startedAt = performance.now();
  let stoppedAt: number | null = null;
  let nextPosition = 0;
  let finishCurrentChunk: (() => Promise<void>) | null = null;
  let finishing: Promise<void> = Promise.resolve();
  let rotationTimer: ReturnType<typeof setTimeout> | undefined;
  let interrupted = false;

  function recordedMs() {
    return Math.round((stoppedAt ?? performance.now()) - startedAt);
  }

  function interrupt(interruption: Interruption) {
    if (interrupted || stoppedAt !== null) return;
    interrupted = true;
    clearTimeout(rotationTimer);
    onInterrupted(interruption);
  }

  function startChunk() {
    const recorder = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: AUDIO_BITS_PER_SECOND });
    const parts: Blob[] = [];
    let timing: ChunkTiming | null = null;

    const stopped = new Promise<void>((resolve) => {
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) parts.push(event.data);
      };
      recorder.onstop = () => {
        const audio = new Blob(parts, { type: recorder.mimeType || mimeType || parts[0]?.type || "" });
        if (timing && audio.size > 0) onChunk({ ...timing, audio });
        resolve();
      };
    });
    recorder.onerror = () => interrupt("recorder_failed");
    recorder.start();
    const started: ChunkTiming = { position: nextPosition++, startMs: recordedMs(), endMs: recordedMs() };
    timing = started;

    finishCurrentChunk = () => {
      started.endMs = recordedMs();
      if (recorder.state !== "inactive") recorder.stop();
      return stopped;
    };
    rotationTimer = setTimeout(() => {
      void finishChunk();
      try {
        startChunk();
      } catch {
        interrupt("recorder_failed");
      }
    }, chunkMs);
  }

  function finishChunk(): Promise<void> {
    clearTimeout(rotationTimer);
    const finish = finishCurrentChunk;
    finishCurrentChunk = null;
    if (finish) finishing = Promise.all([finishing, finish()]).then(() => undefined);
    return finishing;
  }

  startChunk();
  const onTrackEnded = () => interrupt("microphone_ended");
  const tracks = stream.getAudioTracks();
  for (const track of tracks) track.addEventListener("ended", onTrackEnded);

  return {
    async stop() {
      for (const track of tracks) track.removeEventListener("ended", onTrackEnded);
      const finished = finishChunk();
      stoppedAt ??= performance.now();
      await finished;
    },
    elapsedMs: recordedMs,
    recordedParts: () => nextPosition,
  };
}
