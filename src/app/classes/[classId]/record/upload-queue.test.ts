import { describe, expect, it } from "vitest";
import { createUploadQueue, isRetryableStatus, retryDelayMs, type ChunkUpload, type UploadOutcome } from "./upload-queue";

function chunk(position: number) {
  return { position, startMs: position * 30_000, endMs: (position + 1) * 30_000 };
}

describe("retryDelayMs", () => {
  it("doubles from one second and caps at thirty", () => {
    expect([1, 2, 3, 4, 5, 6, 7, 20].map(retryDelayMs)).toEqual([
      1_000, 2_000, 4_000, 8_000, 16_000, 30_000, 30_000, 30_000,
    ]);
  });
});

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
