import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, open, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import type { AudioStorage } from "@/contracts/adapters";
import { contentTypeForKey } from "./content-types";
import { assertValidAudioKey } from "./keys";
import { resolveRange } from "./ranges";

export function createLocalAudioStorage(rootDir: string): AudioStorage {
  const root = path.resolve(rootDir);

  function filePathFor(key: string): string {
    assertValidAudioKey(key);
    return path.join(root, key);
  }

  return {
    kind: "local",

    async save(key, bytes) {
      const filePath = filePathFor(key);
      await mkdir(path.dirname(filePath), { recursive: true });
      const partialPath = `${filePath}.${randomUUID()}.partial`;
      try {
        await writeFile(partialPath, bytes);
        await rename(partialPath, filePath);
      } catch (error) {
        await rm(partialPath, { force: true });
        throw error;
      }
    },

    async read(key, range) {
      const filePath = filePathFor(key);
      const file = await open(filePath).catch((error: unknown) => {
        if (isFileNotFound(error)) return null;
        throw error;
      });
      if (!file) return null;

      try {
        const { size } = await file.stat();
        const returnedRange = range ? resolveRange(range, size) : null;
        const stream = file.createReadStream(returnedRange ?? {});
        return {
          body: Readable.toWeb(stream) as ReadableStream<Uint8Array>,
          contentType: contentTypeForKey(key),
          size,
          range: returnedRange,
        };
      } catch (error) {
        await file.close();
        throw error;
      }
    },

    async delete(key) {
      await rm(filePathFor(key), { force: true });
    },
  };
}

function isFileNotFound(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === "ENOENT";
}
