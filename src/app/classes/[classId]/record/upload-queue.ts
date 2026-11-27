import type { TranscriptionOutcome } from "@/contracts/enums";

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

const FIRST_RETRY_DELAY_MS = 1_000;
const MAX_RETRY_DELAY_MS = 30_000;

export function retryDelayMs(failedAttempts: number): number {
  return Math.min(MAX_RETRY_DELAY_MS, FIRST_RETRY_DELAY_MS * 2 ** (failedAttempts - 1));
}

/** Network failures, server errors, timeouts and rate limits are worth retrying; other refusals will not change. */
export function isRetryableStatus(status: number | null): boolean {
  return status === null || status >= 500 || status === 408 || status === 429;
}

export function isSettled(state: ChunkUploadState): boolean {
  return state.kind === "uploaded" || state.kind === "rejected";
}

export type UploadQueue<Chunk extends ChunkTiming> = {
  add(chunk: Chunk): void;
  /** Resolves once every chunk added so far, and any added meanwhile, is uploaded or rejected. */
  settled(): Promise<void>;
};

/** Each chunk uploads independently and retries with backoff, for as long as the page is open, until it succeeds or is refused. */
export function createUploadQueue<Chunk extends ChunkTiming>({
  upload,
  onChange,
  wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
}: {
  upload: (chunk: Chunk) => Promise<UploadOutcome>;
  onChange: (uploads: readonly ChunkUpload[]) => void;
  wait?: (ms: number) => Promise<void>;
}): UploadQueue<Chunk> {
  const uploads = new Map<number, ChunkUpload>();
  const inFlight = new Set<Promise<void>>();

  function update({ position, startMs, endMs }: ChunkTiming, state: ChunkUploadState) {
    uploads.set(position, { position, startMs, endMs, state });
    onChange([...uploads.values()].sort((a, b) => a.position - b.position));
  }

  async function run(chunk: Chunk) {
    for (let attempt = 1; ; attempt++) {
      update(chunk, { kind: "uploading", attempt });
      const outcome = await upload(chunk).catch(
        (error: unknown): UploadOutcome => ({ ok: false, retryable: true, message: String(error) }),
      );
      if (outcome.ok) return update(chunk, { kind: "uploaded", transcription: outcome.transcription });
      if (!outcome.retryable) return update(chunk, { kind: "rejected", message: outcome.message });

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
