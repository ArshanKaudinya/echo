import type { TranscriptionOutcome } from "@/contracts/enums";
import { retryDelayMs, waitForRetry } from "@/app/_shared/retry";

export type ChunkTiming = { position: number; startMs: number; endMs: number };

export type UploadOutcome =
  | { ok: true; transcription: TranscriptionOutcome }
  | { ok: false; retryable: boolean; message: string };

export type ChunkUploadState =
  | { kind: "uploading"; attempt: number }
  | { kind: "retrying"; attempt: number; retryInMs: number; message: string }
  | { kind: "uploaded"; transcription: TranscriptionOutcome }
  | { kind: "rejected"; message: string };

export type ChunkUpload = ChunkTiming & { state: ChunkUploadState };

/** Where chunks wait until the server has them, so a closed tab or a crash doesn't lose them. */
export type ChunkStore<Chunk> = {
  save(chunk: Chunk): Promise<void>;
  remove(chunk: Chunk): Promise<void>;
};

/** After this many failed attempts at one chunk, the teacher may finish the class without waiting for it. */
export const FAILED_ATTEMPTS_BEFORE_FINISH_OFFER = 4;

/** Network failures, server errors, timeouts and rate limits are worth retrying; other refusals will not change. */
export function isRetryableStatus(status: number | null): boolean {
  return status === null || status >= 500 || status === 408 || status === 429;
}

export function isSettled(state: ChunkUploadState): boolean {
  return state.kind === "uploaded" || state.kind === "rejected";
}

export function isStalled(state: ChunkUploadState): boolean {
  const failedAttempts = state.kind === "retrying" ? state.attempt : state.kind === "uploading" ? state.attempt - 1 : 0;
  return failedAttempts >= FAILED_ATTEMPTS_BEFORE_FINISH_OFFER;
}

export type UploadQueue<Chunk extends ChunkTiming> = {
  add(chunk: Chunk): void;
  /** Resolves once every chunk added so far, and any added meanwhile, is uploaded or rejected. */
  settled(): Promise<void>;
};

/**
 * Each chunk is saved to `store` first, then uploads independently and retries with backoff, for as long as the page is
 * open, until it succeeds or is refused; then it leaves the store. A store that fails only costs that safety net.
 */
export function createUploadQueue<Chunk extends ChunkTiming>({
  upload,
  onChange,
  store = null,
  wait = waitForRetry,
}: {
  upload: (chunk: Chunk) => Promise<UploadOutcome>;
  onChange: (uploads: readonly ChunkUpload[]) => void;
  store?: ChunkStore<Chunk> | null;
  wait?: (ms: number) => Promise<void>;
}): UploadQueue<Chunk> {
  const uploads = new Map<number, ChunkUpload>();
  const inFlight = new Set<Promise<void>>();

  function update({ position, startMs, endMs }: ChunkTiming, state: ChunkUploadState) {
    uploads.set(position, { position, startMs, endMs, state });
    onChange([...uploads.values()].sort((a, b) => a.position - b.position));
  }

  async function settle(chunk: Chunk, state: ChunkUploadState) {
    update(chunk, state);
    await store?.remove(chunk).catch((error: unknown) => console.warn("[recorder] couldn't forget a saved chunk", error));
  }

  async function run(chunk: Chunk) {
    await store?.save(chunk).catch((error: unknown) => console.warn("[recorder] couldn't keep a chunk on this device", error));
    for (let attempt = 1; ; attempt++) {
      update(chunk, { kind: "uploading", attempt });
      const outcome = await upload(chunk).catch(
        (error: unknown): UploadOutcome => ({ ok: false, retryable: true, message: String(error) }),
      );
      if (outcome.ok) return settle(chunk, { kind: "uploaded", transcription: outcome.transcription });
      if (!outcome.retryable) return settle(chunk, { kind: "rejected", message: outcome.message });

      const retryInMs = retryDelayMs(attempt);
      update(chunk, { kind: "retrying", attempt, retryInMs, message: outcome.message });
      await wait(retryInMs);
    }
  }

  return {
    add(chunk) {
      const running: Promise<void> = run(chunk).finally(() => inFlight.delete(running));
      inFlight.add(running);
    },
    async settled() {
      while (inFlight.size > 0) await Promise.all(inFlight);
    },
  };
}
