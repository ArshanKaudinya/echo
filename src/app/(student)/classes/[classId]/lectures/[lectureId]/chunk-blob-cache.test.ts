import { afterEach, describe, expect, it, vi } from "vitest";
import { createChunkBlobCache } from "./chunk-blob-cache";

const CHUNK_0 = "/api/lectures/l1/audio/0";
const CHUNK_1 = "/api/lectures/l1/audio/1";

type PendingFetch = { url: string; signal: AbortSignal; respond: () => void };

/** A fetch that answers only when the test says so, and rejects with an AbortError when its signal aborts, like the real one. */
function stubControlledFetch(): PendingFetch[] {
  const pending: PendingFetch[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(
      (url: string, init: RequestInit) =>
        new Promise<Response>((resolve, reject) => {
          const signal = init.signal!;
          signal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
          pending.push({ url, signal, respond: () => resolve(new Response(new Blob(["audio"]))) });
        }),
    ),
  );
  return pending;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("createChunkBlobCache", () => {
  it("caches a kept chunk's file as an object URL", async () => {
    const fetches = stubControlledFetch();
    const cache = createChunkBlobCache();

    const loading = cache.load(CHUNK_0);
    cache.keep([CHUNK_0]);
    fetches[0]!.respond();

    const objectUrl = await loading;
    expect(objectUrl).toMatch(/^blob:/);
    expect(cache.get(CHUNK_0)).toBe(objectUrl);
  });

  it("aborts a download once its chunk is no longer kept and resolves it to null, not an error", async () => {
    const fetches = stubControlledFetch();
    const cache = createChunkBlobCache();

    const loading = cache.load(CHUNK_0);
    cache.keep([CHUNK_1]);

    expect(fetches[0]!.signal.aborted).toBe(true);
    await expect(loading).resolves.toBeNull();
    expect(cache.get(CHUNK_0)).toBeNull();
  });

  it("downloads an aborted chunk afresh when it is wanted again", async () => {
    const fetches = stubControlledFetch();
    const cache = createChunkBlobCache();

    const abandoned = cache.load(CHUNK_0);
    cache.keep([CHUNK_1]);
    await abandoned;
    const wanted = cache.load(CHUNK_0);
    cache.keep([CHUNK_0]);
    fetches[1]!.respond();

    expect(fetch).toHaveBeenCalledTimes(2);
    await expect(wanted).resolves.toMatch(/^blob:/);
  });

  it("downloads an evicted chunk afresh and forgets its old file", async () => {
    const fetches = stubControlledFetch();
    const cache = createChunkBlobCache();

    const first = cache.load(CHUNK_0);
    cache.keep([CHUNK_0]);
    fetches[0]!.respond();
    const staleObjectUrl = await first;
    cache.evict(CHUNK_0);

    expect(cache.get(CHUNK_0)).toBeNull();

    const second = cache.load(CHUNK_0);
    fetches[1]!.respond();

    expect(fetch).toHaveBeenCalledTimes(2);
    const freshObjectUrl = await second;
    expect(freshObjectUrl).toMatch(/^blob:/);
    expect(freshObjectUrl).not.toBe(staleObjectUrl);
  });

  it("aborts a chunk's download when it is evicted", async () => {
    const fetches = stubControlledFetch();
    const cache = createChunkBlobCache();

    const loading = cache.load(CHUNK_0);
    cache.keep([CHUNK_0]);
    cache.evict(CHUNK_0);

    expect(fetches[0]!.signal.aborted).toBe(true);
    await expect(loading).resolves.toBeNull();
  });

  it("aborts every download when cleared", () => {
    const fetches = stubControlledFetch();
    const cache = createChunkBlobCache();

    void cache.load(CHUNK_0);
    void cache.load(CHUNK_1);
    cache.clear();

    expect(fetches.map((pending) => pending.signal.aborted)).toEqual([true, true]);
  });
});
