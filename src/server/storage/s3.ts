import "server-only";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  NoSuchKey,
  NotFound,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
} from "@aws-sdk/client-s3";
import type { AudioStorage, ByteRange } from "@/contracts/adapters";
import { contentTypeForKey } from "./content-types";
import { assertValidAudioKey } from "./keys";
import { assertWellFormedRange, UnsatisfiableRangeError } from "./ranges";

export interface S3Config {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
}

const CONTENT_RANGE = /^bytes (\d+)-(\d+)\/(\d+)$/;

export function createS3AudioStorage(config: S3Config): AudioStorage {
  const client = new S3Client({
    endpoint: config.endpoint,
    region: config.region,
    credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
    forcePathStyle: true,
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
  const bucket = config.bucket;

  async function objectSize(key: string): Promise<number | null> {
    try {
      const head = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
      return head.ContentLength ?? null;
    } catch (error) {
      if (error instanceof NotFound) return null;
      throw error;
    }
  }

  return {
    kind: "s3",

    async save(key, bytes, contentType) {
      assertValidAudioKey(key);
      await client.send(
        new PutObjectCommand({ Bucket: bucket, Key: key, Body: bytes, ContentType: contentType }),
      );
    },

    async read(key, range) {
      assertValidAudioKey(key);
      if (range) assertWellFormedRange(range);

      let object;
      try {
        object = await client.send(
          new GetObjectCommand({ Bucket: bucket, Key: key, Range: range && rangeHeader(range) }),
        );
      } catch (error) {
        if (error instanceof NoSuchKey) return null;
        if (isInvalidRange(error)) {
          const size = await objectSize(key);
          if (size === null) return null;
          throw new UnsatisfiableRangeError(size);
        }
        throw error;
      }

      if (!object.Body) throw new Error(`S3 returned no body for ${key}.`);
      const contentRange = parseContentRange(object.ContentRange);
      const size = contentRange?.size ?? object.ContentLength;
      if (size === undefined) throw new Error(`S3 returned no size for ${key}.`);
      const wholeObject = { start: 0, end: size - 1 };

      return {
        body: object.Body.transformToWebStream(),
        contentType: object.ContentType ?? contentTypeForKey(key),
        size,
        range: contentRange?.range ?? (range ? wholeObject : null),
      };
    },

    async delete(key) {
      assertValidAudioKey(key);
      await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
    },
  };
}

function parseContentRange(
  header: string | undefined,
): { range: Required<ByteRange>; size: number } | null {
  const match = header?.match(CONTENT_RANGE);
  if (!match) return null;
  const [, start, end, size] = match.map(Number);
  if (start === undefined || end === undefined || size === undefined) return null;
  return { range: { start, end }, size };
}

function rangeHeader(range: ByteRange): string {
  return `bytes=${range.start}-${range.end ?? ""}`;
}

function isInvalidRange(error: unknown): boolean {
  return (
    error instanceof S3ServiceException &&
    (error.name === "InvalidRange" || error.$metadata.httpStatusCode === 416)
  );
}
