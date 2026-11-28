import type { ChunkTiming } from "./upload-queue";

export type RecordedChunk = ChunkTiming & { audio: Blob };

export type ChunkedRecorder = {
  /** Resolves after the final chunk has been handed to `onChunk`. */
  stop(): Promise<void>;
  elapsedMs(): number;
};

const AUDIO_BITS_PER_SECOND = 64_000;

/**
 * Records `stream` as a series of standalone files: every `chunkMs` the current MediaRecorder is stopped
 * and a fresh one started, so each chunk plays on its own.
 */
export function startChunkedRecorder({
  stream,
  mimeType,
  chunkMs,
  onChunk,
  onError,
}: {
  stream: MediaStream;
  mimeType: string | undefined;
  chunkMs: number;
  onChunk: (chunk: RecordedChunk) => void;
  onError: (error: unknown) => void;
}): ChunkedRecorder {
  const startedAt = performance.now();
  let stoppedAt: number | null = null;
  let nextPosition = 0;
  let finishCurrentChunk: (() => Promise<void>) | null = null;
  let rotationTimer: ReturnType<typeof setTimeout> | undefined;

  function recordedMs() {
    return Math.round((stoppedAt ?? performance.now()) - startedAt);
  }

  function startChunk() {
    const recorder = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: AUDIO_BITS_PER_SECOND });
    const position = nextPosition++;
    const startMs = recordedMs();
    const parts: Blob[] = [];
    let endMs = startMs;

    const stopped = new Promise<void>((resolve) => {
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) parts.push(event.data);
      };
      recorder.onstop = () => {
        const audio = new Blob(parts, { type: recorder.mimeType || mimeType || parts[0]?.type || "" });
        if (audio.size > 0) onChunk({ position, startMs, endMs, audio });
        resolve();
      };
    });
    recorder.onerror = onError;
    recorder.start();

    finishCurrentChunk = () => {
      endMs = recordedMs();
      if (recorder.state !== "inactive") recorder.stop();
      return stopped;
    };
    rotationTimer = setTimeout(() => {
      void finishChunk();
      try {
        startChunk();
      } catch (error) {
        onError(error);
      }
    }, chunkMs);
  }

  function finishChunk(): Promise<void> {
    clearTimeout(rotationTimer);
    const finish = finishCurrentChunk;
    finishCurrentChunk = null;
    return finish ? finish() : Promise.resolve();
  }

  startChunk();

  return {
    async stop() {
      const finished = finishChunk();
      stoppedAt ??= performance.now();
      await finished;
    },
    elapsedMs: recordedMs,
  };
}
