import type { TranscriptionOutcome } from "@/contracts/enums";
import { retryDelayMs, waitForRetry } from "@/app/_shared/retry";

export type ChunkTiming = { position: number; startMs: number; endMs: number };

/** `transient` is worth retrying; `refused` will not change on its own; `signed_out` means no upload can succeed in this session. */
export type UploadFailure = "transient" | "refused" | "signed_out";

export type UploadOutcome =
  | { ok: true; transcription: TranscriptionOutcome }
  | { ok: false; failure: UploadFailure; message: string };

export type ChunkUploadState =
  | { kind: "queued" }
  | { kind: "uploading"; attempt: number }
  | { kind: "retrying"; attempt: number; retryInMs: number; message: string }
  | { kind: "uploaded"; transcription: TranscriptionOutcome }
  | { kind: "rejected"; message: string }
  | { kind: "paused" }
  | { kind: "left_out" };

export type ChunkUpload = ChunkTiming & { state: ChunkUploadState };

/** Where chunks wait until the server has them, so a closed tab or a crash doesn't lose them. */
export type ChunkStore<Chunk> = {
  save(chunk: Chunk): Promise<void>;
  remove(chunk: Chunk): Promise<void>;
};

/** After this many failed attempts at one chunk, the teacher may finish the class without waiting for it. */
export const FAILED_ATTEMPTS_BEFORE_FINISH_OFFER = 4;

/** Uploads one queue runs at once, so a backlog doesn't saturate a classroom connection. */
export const MAX_CONCURRENT_UPLOADS = 2;

/** Network failures, server errors, timeouts and rate limits are transient; a 401 means the session ended. */
export function uploadFailureOf(status: number | null): UploadFailure {
  if (status === 401) return "signed_out";
  return status === null || status >= 500 || status === 408 || status === 429 ? "transient" : "refused";
}

/** Nothing more happens to a settled chunk unless the teacher acts. */
export function isSettled(state: ChunkUploadState): boolean {
  return state.kind === "uploaded" || state.kind === "rejected" || state.kind === "paused" || state.kind === "left_out";
}

/** What only this device knows about a recording: parts still being sent, and refused parts kept for the teacher to decide on. */
export type DeviceParts = { sending: number; refused: { count: number; reason: string } | null };

export function devicePartsOf(uploads: readonly ChunkUpload[]): DeviceParts {
  const refusals = uploads.flatMap((upload) => (upload.state.kind === "rejected" ? [upload.state.message] : []));
  return {
    sending: uploads.filter((upload) => !isSettled(upload.state)).length,
    refused: refusals[0] === undefined ? null : { count: refusals.length, reason: refusals[0] },
  };
}

export function isStalled(state: ChunkUploadState): boolean {
  const failedAttempts = state.kind === "retrying" ? state.attempt : state.kind === "uploading" ? state.attempt - 1 : 0;
  return failedAttempts >= FAILED_ATTEMPTS_BEFORE_FINISH_OFFER;
}

export type UploadQueue<Chunk extends ChunkTiming> = {
  add(chunk: Chunk): void;
  /** Resolves once every chunk added so far, and any added meanwhile, is settled. */
  settled(): Promise<void>;
  /** Stops retrying the stalled chunks and keeps them as refused, so the class can finish without them. */
  setAsideStalled(): void;
  /** Sends the refused chunks again. */
  retryRejected(): void;
  /** Deletes the refused chunks from the store; the lecture goes on without them. */
  leaveOutRejected(): Promise<void>;
};

/**
 * Each chunk is saved to `store` first, then uploads and retries with backoff for as long as the page is open, at most
 * MAX_CONCURRENT_UPLOADS at a time. It leaves the store only once uploaded or left out: a refused chunk stays until the
 * teacher decides, and a 401 pauses every upload. A store that fails only costs that safety net.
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
  const unsent = new Map<number, Chunk>();
  const inFlight = new Set<Promise<void>>();
  const slotWaiters: (() => void)[] = [];
  let activeUploads = 0;
  let signedOut = false;
  const setAside = new Set<number>();

  function update({ position, startMs, endMs }: ChunkTiming, state: ChunkUploadState) {
    uploads.set(position, { position, startMs, endMs, state });
    onChange([...uploads.values()].sort((a, b) => a.position - b.position));
  }

  function acquireSlot(): Promise<void> {
    if (activeUploads < MAX_CONCURRENT_UPLOADS) {
      activeUploads++;
      return Promise.resolve();
    }
    return new Promise((resolve) => slotWaiters.push(resolve));
  }

  function releaseSlot() {
    const next = slotWaiters.shift();
    if (next) next();
    else activeUploads--;
  }

  async function forget(chunk: Chunk) {
    unsent.delete(chunk.position);
    await store?.remove(chunk).catch((error: unknown) => console.warn("[recorder] couldn't forget a saved chunk", error));
  }

  async function run(chunk: Chunk) {
    for (let attempt = 1; ; attempt++) {
      if (setAside.has(chunk.position)) return;
      await acquireSlot();
      if (signedOut) {
        releaseSlot();
        return update(chunk, { kind: "paused" });
      }
      update(chunk, { kind: "uploading", attempt });
      const outcome = await upload(chunk).catch(
        (error: unknown): UploadOutcome => ({ ok: false, failure: "transient", message: String(error) }),
      );
      releaseSlot();
      if (outcome.ok) {
        update(chunk, { kind: "uploaded", transcription: outcome.transcription });
        return forget(chunk);
      }
      if (outcome.failure === "signed_out") {
        signedOut = true;
        return update(chunk, { kind: "paused" });
      }
      if (outcome.failure === "refused" || setAside.has(chunk.position)) {
        return update(chunk, { kind: "rejected", message: outcome.message });
      }

      const retryInMs = retryDelayMs(attempt);
      update(chunk, { kind: "retrying", attempt, retryInMs, message: outcome.message });
      await wait(retryInMs);
    }
  }

  async function keepThenRun(chunk: Chunk) {
    await store?.save(chunk).catch((error: unknown) => console.warn("[recorder] couldn't keep a chunk on this device", error));
    await run(chunk);
  }

  function track(work: Promise<void>) {
    const running: Promise<void> = work.finally(() => inFlight.delete(running));
    inFlight.add(running);
  }

  function rejectedChunks(): Chunk[] {
    return [...unsent.values()].filter((chunk) => uploads.get(chunk.position)?.state.kind === "rejected");
  }

  return {
    add(chunk) {
      unsent.set(chunk.position, chunk);
      update(chunk, { kind: "queued" });
      track(keepThenRun(chunk));
    },
    async settled() {
      while (inFlight.size > 0) await Promise.all(inFlight);
    },
    setAsideStalled() {
      for (const chunk of unsent.values()) {
        const current = uploads.get(chunk.position)?.state;
        if (!current || !isStalled(current)) continue;
        setAside.add(chunk.position);
        update(chunk, { kind: "rejected", message: current.kind === "retrying" ? current.message : "" });
      }
    },
    retryRejected() {
      for (const chunk of rejectedChunks()) {
        setAside.delete(chunk.position);
        update(chunk, { kind: "queued" });
        track(run(chunk));
      }
    },
    async leaveOutRejected() {
      await Promise.all(
        rejectedChunks().map((chunk) => {
          update(chunk, { kind: "left_out" });
          return forget(chunk);
        }),
      );
    },
  };
}
