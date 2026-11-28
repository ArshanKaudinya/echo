import { describe, expect, it, vi } from "vitest";
import {
  createUploadQueue,
  isRetryableStatus,
  isStalled,
  type ChunkStore,
  type ChunkTiming,
  type ChunkUpload,
  type UploadOutcome,
} from "./upload-queue";

function chunk(position: number) {
  return { position, startMs: position * 30_000, endMs: (position + 1) * 30_000 };
}

describe("isRetryableStatus", () => {
  it("retries network failures, server errors, timeouts and rate limits", () => {
    expect([null, 500, 502, 503, 408, 429].every(isRetryableStatus)).toBe(true);
  });

  it("gives up on refusals that will not change", () => {
    expect([400, 401, 403, 404, 409, 413].some(isRetryableStatus)).toBe(false);
  });
});

describe("createUploadQueue", () => {
  it("retries a failing upload with backoff until it succeeds", async () => {
    const outcomes: UploadOutcome[] = [
      { ok: false, retryable: true, message: "offline" },
      { ok: false, retryable: true, message: "offline" },
      { ok: true, transcription: "transcribed" },
    ];
    const waits: number[] = [];
    const snapshots: ChunkUpload[][] = [];
    const queue = createUploadQueue({
      upload: async () => outcomes.shift()!,
      onChange: (uploads) => snapshots.push([...uploads]),
      wait: async (ms) => {
        waits.push(ms);
      },
    });

    queue.add(chunk(0));
    await queue.settled();

    expect(waits).toEqual([1_000, 2_000]);
    expect(snapshots.map(([upload]) => upload?.state.kind)).toEqual([
      "uploading",
      "retrying",
      "uploading",
      "retrying",
      "uploading",
      "uploaded",
    ]);
    expect(snapshots.at(-1)).toEqual([{ ...chunk(0), state: { kind: "uploaded", transcription: "transcribed" } }]);
  });

  it("rejects a refused upload without retrying", async () => {
    let attempts = 0;
    let latest: readonly ChunkUpload[] = [];
    const queue = createUploadQueue({
      upload: async () => {
        attempts++;
        return { ok: false, retryable: false, message: "This lecture is already published." };
      },
      onChange: (uploads) => {
        latest = uploads;
      },
      wait: async () => {},
    });

    queue.add(chunk(0));
    await queue.settled();

    expect(attempts).toBe(1);
    expect(latest).toEqual([{ ...chunk(0), state: { kind: "rejected", message: "This lecture is already published." } }]);
  });

  it("keeps uploading later chunks while an earlier one is retrying", async () => {
    let releaseRetry: () => void = () => {};
    let latest: readonly ChunkUpload[] = [];
    let firstChunkAttempts = 0;
    const queue = createUploadQueue({
      upload: async ({ position }): Promise<UploadOutcome> => {
        if (position === 0 && ++firstChunkAttempts === 1) return { ok: false, retryable: true, message: "timeout" };
        return { ok: true, transcription: "transcribed" };
      },
      onChange: (uploads) => {
        latest = uploads;
      },
      wait: () => new Promise((resolve) => (releaseRetry = resolve)),
    });

    queue.add(chunk(0));
    await Promise.resolve();
    queue.add(chunk(1));
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(latest.map((upload) => [upload.position, upload.state.kind])).toEqual([
      [0, "retrying"],
      [1, "uploaded"],
    ]);
    releaseRetry();
    await queue.settled();
    expect(latest.map((upload) => upload.state.kind)).toEqual(["uploaded", "uploaded"]);
  });

  it("treats a thrown upload as retryable", async () => {
    let calls = 0;
    const queue = createUploadQueue({
      upload: async () => {
        calls++;
        if (calls === 1) throw new Error("socket hang up");
        return { ok: true, transcription: "key_not_set" };
      },
      onChange: () => {},
      wait: async () => {},
    });

    queue.add(chunk(0));
    await queue.settled();

    expect(calls).toBe(2);
  });
});

describe("isStalled", () => {
  it("is false until a chunk has failed four times", () => {
    expect(isStalled({ kind: "retrying", attempt: 3, retryInMs: 4_000, message: "offline" })).toBe(false);
    expect(isStalled({ kind: "uploading", attempt: 4 })).toBe(false);
  });

  it("is true once a chunk has failed four times, while it retries or tries again", () => {
    expect(isStalled({ kind: "retrying", attempt: 4, retryInMs: 8_000, message: "offline" })).toBe(true);
    expect(isStalled({ kind: "uploading", attempt: 5 })).toBe(true);
  });

  it("is false for settled chunks", () => {
    expect(isStalled({ kind: "uploaded", transcription: "transcribed" })).toBe(false);
    expect(isStalled({ kind: "rejected", message: "Already published." })).toBe(false);
  });
});

describe("createUploadQueue with a store", () => {
  function memoryStore() {
    const saved = new Map<number, ChunkTiming>();
    const events: string[] = [];
    const store: ChunkStore<ChunkTiming> = {
      save: async (chunk) => {
        saved.set(chunk.position, chunk);
        events.push(`save ${chunk.position}`);
      },
      remove: async (chunk) => {
        saved.delete(chunk.position);
        events.push(`remove ${chunk.position}`);
      },
    };
    return { store, saved, events };
  }

  it("saves a chunk before uploading it and forgets it once uploaded", async () => {
    const { store, saved, events } = memoryStore();
    const queue = createUploadQueue({
      upload: async (uploaded) => {
        events.push(`upload ${uploaded.position}`);
        return { ok: true, transcription: "transcribed" };
      },
      onChange: () => {},
      store,
      wait: async () => {},
    });

    queue.add(chunk(0));
    await queue.settled();

    expect(events).toEqual(["save 0", "upload 0", "remove 0"]);
    expect(saved.size).toBe(0);
  });

  it("forgets a chunk the server refused", async () => {
    const { store, saved } = memoryStore();
    const queue = createUploadQueue({
      upload: async () => ({ ok: false, retryable: false, message: "This lecture is already published." }),
      onChange: () => {},
      store,
      wait: async () => {},
    });

    queue.add(chunk(2));
    await queue.settled();

    expect(saved.size).toBe(0);
  });

  it("keeps a chunk saved while its upload is retrying", async () => {
    const { store, saved } = memoryStore();
    let releaseRetry: () => void = () => {};
    let attempts = 0;
    const queue = createUploadQueue({
      upload: async (): Promise<UploadOutcome> =>
        ++attempts === 1 ? { ok: false, retryable: true, message: "offline" } : { ok: true, transcription: "transcribed" },
      onChange: () => {},
      store,
      wait: () => new Promise((resolve) => (releaseRetry = resolve)),
    });

    queue.add(chunk(1));
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect([...saved.keys()]).toEqual([1]);
    releaseRetry();
    await queue.settled();
    expect(saved.size).toBe(0);
  });

  it("still uploads when the store can't save", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    let latest: readonly ChunkUpload[] = [];
    const queue = createUploadQueue({
      upload: async () => ({ ok: true, transcription: "transcribed" }),
      onChange: (uploads) => {
        latest = uploads;
      },
      store: {
        save: async () => {
          throw new DOMException("Quota exceeded", "QuotaExceededError");
        },
        remove: async () => {},
      },
      wait: async () => {},
    });

    queue.add(chunk(0));
    await queue.settled();

    expect(latest).toEqual([{ ...chunk(0), state: { kind: "uploaded", transcription: "transcribed" } }]);
    vi.mocked(console.warn).mockRestore();
  });
});

describe("createUploadQueue retrying by default", () => {
  it("retries as soon as the browser comes back online instead of waiting out the delay", async () => {
    vi.useFakeTimers();
    const browserWindow = new EventTarget();
    vi.stubGlobal("window", browserWindow);
    let attempts = 0;
    let latest: readonly ChunkUpload[] = [];
    const queue = createUploadQueue({
      upload: async (): Promise<UploadOutcome> =>
        ++attempts === 1 ? { ok: false, retryable: true, message: "offline" } : { ok: true, transcription: "transcribed" },
      onChange: (uploads) => {
        latest = uploads;
      },
    });

    queue.add(chunk(0));
    await vi.advanceTimersByTimeAsync(0);
    expect(latest.map((upload) => upload.state.kind)).toEqual(["retrying"]);

    browserWindow.dispatchEvent(new Event("online"));
    await queue.settled();

    expect(attempts).toBe(2);
    expect(latest.map((upload) => upload.state.kind)).toEqual(["uploaded"]);
    vi.useRealTimers();
  });
});
