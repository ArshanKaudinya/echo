import { describe, expect, it, vi } from "vitest";
import {
  createUploadQueue,
  devicePartsOf,
  isStalled,
  MAX_CONCURRENT_UPLOADS,
  uploadFailureOf,
  type ChunkStore,
  type ChunkTiming,
  type ChunkUpload,
  type UploadOutcome,
} from "./upload-queue";

function chunk(position: number) {
  return { position, startMs: position * 30_000, endMs: (position + 1) * 30_000 };
}

describe("uploadFailureOf", () => {
  it("treats network failures, server errors, timeouts and rate limits as transient", () => {
    expect([null, 500, 502, 503, 408, 429].map(uploadFailureOf)).toEqual(Array(6).fill("transient"));
  });

  it("treats refusals that will not change on their own as refused", () => {
    expect([400, 403, 404, 409, 413].map(uploadFailureOf)).toEqual(Array(5).fill("refused"));
  });

  it("treats a 401 as the session having ended", () => {
    expect(uploadFailureOf(401)).toBe("signed_out");
  });
});

describe("createUploadQueue", () => {
  it("retries a failing upload with backoff until it succeeds", async () => {
    const outcomes: UploadOutcome[] = [
      { ok: false, failure: "transient", message: "offline" },
      { ok: false, failure: "transient", message: "offline" },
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
      "queued",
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
        return { ok: false, failure: "refused", message: "This lecture is already published." };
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
        if (position === 0 && ++firstChunkAttempts === 1) return { ok: false, failure: "transient", message: "timeout" };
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

  it("treats a thrown upload as transient", async () => {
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

describe("createUploadQueue setting stalled chunks aside", () => {
  it("stops retrying a stalled chunk, counts it as refused, and sends it again on retry", async () => {
    let failing = true;
    let uploadsTried = 0;
    let latest: ChunkUpload[] = [];
    let releaseWait: () => void = () => {};
    const queue = createUploadQueue({
      upload: async () => {
        uploadsTried++;
        return failing
          ? { ok: false, failure: "transient", message: "Server error" }
          : { ok: true, transcription: "transcribed" };
      },
      onChange: (uploads) => {
        latest = [...uploads];
      },
      wait: (ms) =>
        ms >= 8_000 ? new Promise<void>((resolve) => (releaseWait = resolve)) : Promise.resolve(),
    });

    queue.add(chunk(0));
    await vi.waitFor(() => expect(isStalled(latest[0]!.state)).toBe(true));
    queue.setAsideStalled();
    const triedBeforeSetAside = uploadsTried;
    releaseWait();
    await queue.settled();

    expect(latest[0]?.state).toEqual({ kind: "rejected", message: "Server error" });
    expect(uploadsTried).toBe(triedBeforeSetAside);

    failing = false;
    queue.retryRejected();
    await queue.settled();

    expect(latest[0]?.state).toEqual({ kind: "uploaded", transcription: "transcribed" });
  });
});

describe("devicePartsOf", () => {
  it("counts the parts still sending and the refused parts kept on this device, with the first refusal's reason", () => {
    expect(
      devicePartsOf([
        { position: 0, startMs: 0, endMs: 30_000, state: { kind: "uploaded", transcription: "transcribed" } },
        { position: 1, startMs: 30_000, endMs: 60_000, state: { kind: "rejected", message: "That recording is empty." } },
        { position: 2, startMs: 60_000, endMs: 90_000, state: { kind: "retrying", attempt: 2, retryInMs: 4_000, message: "offline" } },
        { position: 3, startMs: 90_000, endMs: 120_000, state: { kind: "rejected", message: "That recording is over 8 MB." } },
        { position: 4, startMs: 120_000, endMs: 150_000, state: { kind: "left_out" } },
      ]),
    ).toEqual({ sending: 1, refused: { count: 2, reason: "That recording is empty." } });
  });

  it("knows of nothing once every part has arrived", () => {
    expect(
      devicePartsOf([{ position: 0, startMs: 0, endMs: 30_000, state: { kind: "uploaded", transcription: "failed" } }]),
    ).toEqual({ sending: 0, refused: null });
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

  it("keeps a chunk refused with a 409 on this device", async () => {
    const { store, saved } = memoryStore();
    let latest: readonly ChunkUpload[] = [];
    const queue = createUploadQueue({
      upload: async () => ({ ok: false, failure: uploadFailureOf(409), message: "This lecture is already published." }),
      onChange: (uploads) => {
        latest = uploads;
      },
      store,
      wait: async () => {},
    });

    queue.add(chunk(2));
    await queue.settled();

    expect([...saved.keys()]).toEqual([2]);
    expect(latest).toEqual([{ ...chunk(2), state: { kind: "rejected", message: "This lecture is already published." } }]);
  });

  it("keeps a chunk refused with a 413 on this device", async () => {
    const { store, saved } = memoryStore();
    const queue = createUploadQueue({
      upload: async () => ({ ok: false, failure: uploadFailureOf(413), message: "That recording is over 4 MB." }),
      onChange: () => {},
      store,
      wait: async () => {},
    });

    queue.add(chunk(0));
    await queue.settled();

    expect([...saved.keys()]).toEqual([0]);
  });

  it("sends refused chunks again when the teacher retries, and forgets them once uploaded", async () => {
    const { store, saved } = memoryStore();
    let attempts = 0;
    let latest: readonly ChunkUpload[] = [];
    const queue = createUploadQueue({
      upload: async (): Promise<UploadOutcome> =>
        ++attempts === 1
          ? { ok: false, failure: "refused", message: "That lecture doesn't exist." }
          : { ok: true, transcription: "transcribed" },
      onChange: (uploads) => {
        latest = uploads;
      },
      store,
      wait: async () => {},
    });
    queue.add(chunk(0));
    await queue.settled();

    queue.retryRejected();
    await queue.settled();

    expect(attempts).toBe(2);
    expect(latest).toEqual([{ ...chunk(0), state: { kind: "uploaded", transcription: "transcribed" } }]);
    expect(saved.size).toBe(0);
  });

  it("deletes refused chunks only when the teacher leaves them out", async () => {
    const { store, saved } = memoryStore();
    let latest: readonly ChunkUpload[] = [];
    const queue = createUploadQueue({
      upload: async ({ position }): Promise<UploadOutcome> =>
        position === 1
          ? { ok: false, failure: "refused", message: "That recording is empty." }
          : { ok: true, transcription: "transcribed" },
      onChange: (uploads) => {
        latest = uploads;
      },
      store,
      wait: async () => {},
    });
    queue.add(chunk(0));
    queue.add(chunk(1));
    await queue.settled();
    expect([...saved.keys()]).toEqual([1]);

    await queue.leaveOutRejected();

    expect(saved.size).toBe(0);
    expect(latest.map((upload) => upload.state.kind)).toEqual(["uploaded", "left_out"]);
  });

  it("pauses every upload after a 401 and keeps the chunks on this device", async () => {
    const { store, saved } = memoryStore();
    const uploaded: number[] = [];
    let latest: readonly ChunkUpload[] = [];
    const queue = createUploadQueue({
      upload: async ({ position }): Promise<UploadOutcome> => {
        uploaded.push(position);
        return { ok: false, failure: uploadFailureOf(401), message: "Sign in to record a class." };
      },
      onChange: (uploads) => {
        latest = uploads;
      },
      store,
      wait: async () => {},
    });

    queue.add(chunk(0));
    await queue.settled();
    queue.add(chunk(1));
    await queue.settled();

    expect(uploaded).toEqual([0]);
    expect(latest.map((upload) => upload.state.kind)).toEqual(["paused", "paused"]);
    expect([...saved.keys()]).toEqual([0, 1]);
  });

  it("keeps a chunk saved while its upload is retrying", async () => {
    const { store, saved } = memoryStore();
    let releaseRetry: () => void = () => {};
    let attempts = 0;
    const queue = createUploadQueue({
      upload: async (): Promise<UploadOutcome> =>
        ++attempts === 1 ? { ok: false, failure: "transient", message: "offline" } : { ok: true, transcription: "transcribed" },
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

describe("createUploadQueue concurrency", () => {
  it("never runs more than two uploads at once, across new chunks and retries", async () => {
    let running = 0;
    let mostAtOnce = 0;
    const failedOnce = new Set<number>();
    const queue = createUploadQueue({
      upload: async ({ position }): Promise<UploadOutcome> => {
        running++;
        mostAtOnce = Math.max(mostAtOnce, running);
        await new Promise((resolve) => setTimeout(resolve, 1));
        running--;
        if (position % 2 === 0 && !failedOnce.has(position)) {
          failedOnce.add(position);
          return { ok: false, failure: "transient", message: "timeout" };
        }
        return { ok: true, transcription: "transcribed" };
      },
      onChange: () => {},
      wait: async () => {},
    });

    for (let position = 0; position < 8; position++) queue.add(chunk(position));
    await queue.settled();

    expect(MAX_CONCURRENT_UPLOADS).toBe(2);
    expect(mostAtOnce).toBe(2);
  });

  it("shows chunks beyond the limit as queued until a slot frees", async () => {
    const releases: (() => void)[] = [];
    let latest: readonly ChunkUpload[] = [];
    const queue = createUploadQueue({
      upload: () =>
        new Promise<UploadOutcome>((resolve) => releases.push(() => resolve({ ok: true, transcription: "transcribed" }))),
      onChange: (uploads) => {
        latest = uploads;
      },
      wait: async () => {},
    });

    queue.add(chunk(0));
    queue.add(chunk(1));
    queue.add(chunk(2));
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(latest.map((upload) => upload.state.kind)).toEqual(["uploading", "uploading", "queued"]);
    releases[0]!();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(latest.map((upload) => upload.state.kind)).toEqual(["uploaded", "uploading", "uploading"]);
    releases[1]!();
    releases[2]!();
    await queue.settled();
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
        ++attempts === 1 ? { ok: false, failure: "transient", message: "offline" } : { ok: true, transcription: "transcribed" },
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
