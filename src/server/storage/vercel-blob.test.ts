import { BlobError, BlobNotFoundError, del, get, head, put } from "@vercel/blob";
import { afterEach, describe, expect, it, vi } from "vitest";
import { UnsatisfiableRangeError } from "./ranges";
import { createVercelBlobAudioStorage } from "./vercel-blob";

vi.mock("@vercel/blob", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@vercel/blob")>();
  return { ...actual, put: vi.fn(), get: vi.fn(), head: vi.fn(), del: vi.fn() };
});

function getResult(bytes: number[], headers: Record<string, string>, contentType: string | null = "audio/webm") {
  return {
    statusCode: 200,
    stream: new Response(new Uint8Array(bytes)).body,
    headers: new Headers(headers),
    blob: { contentType },
  } as unknown as Awaited<ReturnType<typeof get>>;
}

async function readAll(stream: ReadableStream<Uint8Array>): Promise<number[]> {
  return [...new Uint8Array(await new Response(stream).arrayBuffer())];
}

describe("Vercel Blob audio storage", () => {
  afterEach(() => {
    vi.resetAllMocks();
  });

  it("uploads privately with the content type and allows re-saving a key", async () => {
    await createVercelBlobAudioStorage().save("lectures/abc/0003.webm", new Uint8Array([1, 2, 3]), "audio/webm");

    expect(put).toHaveBeenCalledWith("lectures/abc/0003.webm", Buffer.from([1, 2, 3]), {
      access: "private",
      contentType: "audio/webm",
      allowOverwrite: true,
    });
  });

  it("reads a whole blob with its size and no range", async () => {
    vi.mocked(get).mockResolvedValue(getResult([1, 2, 3, 4], { "content-length": "4" }));

    const audio = await createVercelBlobAudioStorage().read("lectures/abc/0003.webm");

    expect(get).toHaveBeenCalledWith("lectures/abc/0003.webm", { access: "private", headers: undefined });
    expect(audio).toMatchObject({ contentType: "audio/webm", size: 4, range: null });
    expect(await readAll(audio!.body)).toEqual([1, 2, 3, 4]);
  });

  it("forwards a byte range and reports the range and total size from Content-Range", async () => {
    vi.mocked(get).mockResolvedValue(
      getResult([3, 4], { "content-range": "bytes 2-3/10", "content-length": "2" }),
    );

    const audio = await createVercelBlobAudioStorage().read("lectures/abc/0003.webm", { start: 2, end: 3 });

    expect(get).toHaveBeenCalledWith("lectures/abc/0003.webm", {
      access: "private",
      headers: { range: "bytes=2-3" },
    });
    expect(audio).toMatchObject({ size: 10, range: { start: 2, end: 3 } });
  });

  it("treats a full response to a range request as the whole object", async () => {
    vi.mocked(get).mockResolvedValue(getResult([1, 2, 3, 4, 5], { "content-length": "5" }));

    const audio = await createVercelBlobAudioStorage().read("lectures/abc/0003.webm", { start: 1 });

    expect(audio).toMatchObject({ size: 5, range: { start: 0, end: 4 } });
  });

  it("falls back to the key's content type when the blob has none", async () => {
    vi.mocked(get).mockResolvedValue(getResult([1], { "content-length": "1" }, null));

    const audio = await createVercelBlobAudioStorage().read("lectures/abc/0003.m4a");

    expect(audio?.contentType).toBe("audio/mp4");
  });

  it("resolves null for a missing blob", async () => {
    vi.mocked(get).mockResolvedValue(null);

    expect(await createVercelBlobAudioStorage().read("lectures/abc/missing.webm")).toBeNull();
  });

  it("reports the real size when a range starts past the end", async () => {
    vi.mocked(get).mockRejectedValue(new BlobError("Failed to fetch blob: 416 Range Not Satisfiable"));
    vi.mocked(head).mockResolvedValue({ size: 10 } as Awaited<ReturnType<typeof head>>);

    const read = createVercelBlobAudioStorage().read("lectures/abc/0003.webm", { start: 50 });

    await expect(read).rejects.toEqual(new UnsatisfiableRangeError(10));
  });

  it("resolves null when an unsatisfiable range targets a blob that no longer exists", async () => {
    vi.mocked(get).mockRejectedValue(new BlobError("Failed to fetch blob: 416 Range Not Satisfiable"));
    vi.mocked(head).mockRejectedValue(new BlobNotFoundError());

    expect(await createVercelBlobAudioStorage().read("lectures/abc/0003.webm", { start: 50 })).toBeNull();
  });

  it("rethrows other provider errors", async () => {
    vi.mocked(get).mockRejectedValue(new BlobError("Failed to fetch blob: 500 Internal Server Error"));

    await expect(createVercelBlobAudioStorage().read("lectures/abc/0003.webm", { start: 0 })).rejects.toThrow(
      "500",
    );
  });

  it("deletes by key", async () => {
    await createVercelBlobAudioStorage().delete("lectures/abc/0003.webm");

    expect(del).toHaveBeenCalledWith("lectures/abc/0003.webm");
  });
});
