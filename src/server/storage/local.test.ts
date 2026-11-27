import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { StoredAudio } from "@/contracts/adapters";
import { getAudioStorage, UnsatisfiableRangeError } from "@/server/storage";
import { InvalidAudioKeyError } from "./keys";
import { InvalidByteRangeError } from "./ranges";

const tenBytes = new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);

async function bytesOf(stored: StoredAudio | null): Promise<number[]> {
  if (!stored) throw new Error("expected stored audio");
  return [...new Uint8Array(await new Response(stored.body).arrayBuffer())];
}

describe("local audio storage", () => {
  let rootDir: string;

  beforeEach(async () => {
    rootDir = await mkdtemp(path.join(tmpdir(), "echo-audio-"));
    vi.stubEnv("AUDIO_STORAGE_DIR", rootDir);
    vi.stubEnv("S3_ENDPOINT", "");
    vi.stubEnv("S3_REGION", "");
    vi.stubEnv("S3_BUCKET", "");
    vi.stubEnv("S3_ACCESS_KEY_ID", "");
    vi.stubEnv("S3_SECRET_ACCESS_KEY", "");
  });

  afterEach(async () => {
    await rm(rootDir, { recursive: true, force: true });
  });

  it("saves into nested directories and reads the whole file back", async () => {
    const storage = getAudioStorage();

    await storage.save("lectures/abc/0003.webm", tenBytes, "audio/webm");
    const stored = await storage.read("lectures/abc/0003.webm");

    expect(stored).toMatchObject({ contentType: "audio/webm", size: 10, range: null });
    expect(await bytesOf(stored)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(await readdir(path.join(rootDir, "lectures/abc"))).toEqual(["0003.webm"]);
  });

  it("overwrites an existing key", async () => {
    const storage = getAudioStorage();

    await storage.save("lectures/abc/0003.webm", tenBytes, "audio/webm");
    await storage.save("lectures/abc/0003.webm", new Uint8Array([42]), "audio/webm");

    expect(await bytesOf(await storage.read("lectures/abc/0003.webm"))).toEqual([42]);
  });

  it("reads an inclusive byte range and reports the total size", async () => {
    const storage = getAudioStorage();
    await storage.save("lectures/abc/0003.webm", tenBytes, "audio/webm");

    const stored = await storage.read("lectures/abc/0003.webm", { start: 2, end: 5 });

    expect(stored).toMatchObject({ size: 10, range: { start: 2, end: 5 } });
    expect(await bytesOf(stored)).toEqual([2, 3, 4, 5]);
  });

  it("reads an open-ended range to the last byte", async () => {
    const storage = getAudioStorage();
    await storage.save("lectures/abc/0003.webm", tenBytes, "audio/webm");

    const stored = await storage.read("lectures/abc/0003.webm", { start: 7 });

    expect(stored).toMatchObject({ size: 10, range: { start: 7, end: 9 } });
    expect(await bytesOf(stored)).toEqual([7, 8, 9]);
  });

  it("clamps a range that ends past the file", async () => {
    const storage = getAudioStorage();
    await storage.save("lectures/abc/0003.webm", tenBytes, "audio/webm");

    const stored = await storage.read("lectures/abc/0003.webm", { start: 8, end: 500 });

    expect(stored).toMatchObject({ size: 10, range: { start: 8, end: 9 } });
    expect(await bytesOf(stored)).toEqual([8, 9]);
  });

  it("rejects a range that starts past the file with the total size", async () => {
    const storage = getAudioStorage();
    await storage.save("lectures/abc/0003.webm", tenBytes, "audio/webm");

    const read = storage.read("lectures/abc/0003.webm", { start: 10 });

    await expect(read).rejects.toBeInstanceOf(UnsatisfiableRangeError);
    await expect(read).rejects.toMatchObject({ size: 10 });
  });

  it("rejects a malformed range", async () => {
    const storage = getAudioStorage();
    await storage.save("lectures/abc/0003.webm", tenBytes, "audio/webm");

    await expect(storage.read("lectures/abc/0003.webm", { start: 5, end: 2 })).rejects.toBeInstanceOf(
      InvalidByteRangeError,
    );
    await expect(storage.read("lectures/abc/0003.webm", { start: -1 })).rejects.toBeInstanceOf(
      InvalidByteRangeError,
    );
    await expect(storage.read("lectures/abc/0003.webm", { start: 1.5 })).rejects.toBeInstanceOf(
      InvalidByteRangeError,
    );
  });

  it("returns null for a missing key, with or without a range", async () => {
    const storage = getAudioStorage();

    await expect(storage.read("lectures/abc/missing.webm")).resolves.toBeNull();
    await expect(storage.read("lectures/abc/missing.webm", { start: 0, end: 3 })).resolves.toBeNull();
  });

  it("derives the content type from the key's extension", async () => {
    const storage = getAudioStorage();
    await storage.save("clips/a.opus", tenBytes, "audio/ogg");
    await storage.save("clips/b.m4a", tenBytes, "audio/mp4");
    await storage.save("clips/c.MP3", tenBytes, "audio/mpeg");
    await storage.save("clips/d.wav", tenBytes, "audio/wav");
    await storage.save("clips/e.bin", tenBytes, "application/octet-stream");

    expect((await storage.read("clips/a.opus"))?.contentType).toBe("audio/ogg");
    expect((await storage.read("clips/b.m4a"))?.contentType).toBe("audio/mp4");
    expect((await storage.read("clips/c.MP3"))?.contentType).toBe("audio/mpeg");
    expect((await storage.read("clips/d.wav"))?.contentType).toBe("audio/wav");
    expect((await storage.read("clips/e.bin"))?.contentType).toBe("application/octet-stream");
  });

  it("deletes a file and treats deleting a missing key as success", async () => {
    const storage = getAudioStorage();
    await storage.save("lectures/abc/0003.webm", tenBytes, "audio/webm");

    await storage.delete("lectures/abc/0003.webm");
    await storage.delete("lectures/abc/0003.webm");
    await storage.delete("lectures/never-saved/0001.webm");

    await expect(storage.read("lectures/abc/0003.webm")).resolves.toBeNull();
  });

  it.each([
    ["/etc/passwd.webm", "absolute path"],
    ["lectures/../../escape.webm", "parent segment"],
    ["lectures/./0003.webm", "current-directory segment"],
    ["lectures//0003.webm", "empty segment"],
    ["lectures/abc/", "trailing slash"],
    ["lectures/abc/0003", "no extension"],
    ["lectures/abc/00 03.webm", "space"],
    ["lectures\\abc\\0003.webm", "backslash"],
    ["", "empty key"],
  ])("throws InvalidAudioKeyError for %j (%s)", async (key) => {
    const storage = getAudioStorage();

    await expect(storage.save(key, tenBytes, "audio/webm")).rejects.toBeInstanceOf(InvalidAudioKeyError);
    await expect(storage.read(key)).rejects.toBeInstanceOf(InvalidAudioKeyError);
    await expect(storage.delete(key)).rejects.toBeInstanceOf(InvalidAudioKeyError);
  });
});
