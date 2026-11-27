import "server-only";
import { BlobError, BlobNotFoundError, del, get, head, put } from "@vercel/blob";
import type { AudioStorage } from "@/contracts/adapters";
import { contentTypeForKey } from "./content-types";
import { assertValidAudioKey } from "./keys";
import { assertWellFormedRange, parseContentRange, rangeHeader, UnsatisfiableRangeError } from "./ranges";

/** Credentials come from the environment at call time: OIDC with BLOB_STORE_ID on Vercel, else BLOB_READ_WRITE_TOKEN. */
export function createVercelBlobAudioStorage(): AudioStorage {
  async function blobSize(key: string): Promise<number | null> {
    try {
      return (await head(key)).size;
    } catch (error) {
      if (error instanceof BlobNotFoundError) return null;
      throw error;
    }
  }

  return {
    kind: "vercel_blob",

    async save(key, bytes, contentType) {
      assertValidAudioKey(key);
      await put(key, Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength), {
        access: "private",
        contentType,
        allowOverwrite: true,
      });
    },

    async read(key, range) {
      assertValidAudioKey(key);
      if (range) assertWellFormedRange(range);

      let result;
      try {
        result = await get(key, {
          access: "private",
          headers: range ? { range: rangeHeader(range) } : undefined,
        });
      } catch (error) {
        if (range && isUnsatisfiableRange(error)) {
          const size = await blobSize(key);
          if (size === null) return null;
          throw new UnsatisfiableRangeError(size);
        }
        throw error;
      }
      if (!result?.stream) return null;

      const contentRange = parseContentRange(result.headers.get("content-range"));
      const contentLength = result.headers.get("content-length");
      const size = contentRange?.size ?? (contentLength === null ? undefined : Number(contentLength));
      if (size === undefined || !Number.isSafeInteger(size)) {
        throw new Error(`Vercel Blob returned no size for ${key}.`);
      }

      return {
        body: result.stream,
        contentType: result.blob.contentType ?? contentTypeForKey(key),
        size,
        range: contentRange?.range ?? (range ? { start: 0, end: size - 1 } : null),
      };
    },

    async delete(key) {
      assertValidAudioKey(key);
      await del(key);
    },
  };
}

function isUnsatisfiableRange(error: unknown): boolean {
  return error instanceof BlobError && /\b416\b/.test(error.message);
}
