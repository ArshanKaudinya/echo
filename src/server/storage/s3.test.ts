import {
  GetObjectCommand,
  HeadObjectCommand,
  NoSuchKey,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
} from "@aws-sdk/client-s3";
import { afterEach, describe, expect, it, vi } from "vitest";
import { UnsatisfiableRangeError } from "./ranges";
import { createS3AudioStorage } from "./s3";

const r2Config = {
  endpoint: "https://account-id.r2.cloudflarestorage.com",
  region: "auto",
  bucket: "echo-audio",
  accessKeyId: "AKIA-EXAMPLE",
  secretAccessKey: "super-secret-value",
};

function bodyOf(bytes: number[]) {
  return { transformToWebStream: () => new Response(new Uint8Array(bytes)).body };
}

describe("S3 audio storage", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("puts the object with its content type", async () => {
    const send = vi.spyOn(S3Client.prototype, "send").mockResolvedValue({} as never);

    await createS3AudioStorage(r2Config).save("lectures/abc/0003.webm", new Uint8Array([1, 2]), "audio/webm");

    const command = send.mock.calls[0]![0];
    expect(command).toBeInstanceOf(PutObjectCommand);
    expect(command.input).toMatchObject({
      Bucket: "echo-audio",
      Key: "lectures/abc/0003.webm",
      ContentType: "audio/webm",
    });
  });

  it("requests an inclusive Range and reports the total size from Content-Range", async () => {
    const send = vi.spyOn(S3Client.prototype, "send").mockResolvedValue({
      Body: bodyOf([2, 3, 4, 5]),
      ContentType: "audio/webm",
      ContentLength: 4,
      ContentRange: "bytes 2-5/10",
    } as never);

    const stored = await createS3AudioStorage(r2Config).read("lectures/abc/0003.webm", { start: 2, end: 5 });

    const command = send.mock.calls[0]![0];
    expect(command).toBeInstanceOf(GetObjectCommand);
    expect(command.input).toMatchObject({ Bucket: "echo-audio", Key: "lectures/abc/0003.webm", Range: "bytes=2-5" });
    expect(stored).toMatchObject({ contentType: "audio/webm", size: 10, range: { start: 2, end: 5 } });
    expect([...new Uint8Array(await new Response(stored!.body).arrayBuffer())]).toEqual([2, 3, 4, 5]);
  });

  it("sends an open-ended Range when no end is given", async () => {
    const send = vi.spyOn(S3Client.prototype, "send").mockResolvedValue({
      Body: bodyOf([7, 8, 9]),
      ContentType: "audio/webm",
      ContentLength: 3,
      ContentRange: "bytes 7-9/10",
    } as never);

    const stored = await createS3AudioStorage(r2Config).read("lectures/abc/0003.webm", { start: 7 });

    expect(send.mock.calls[0]![0].input).toMatchObject({ Range: "bytes=7-" });
    expect(stored).toMatchObject({ size: 10, range: { start: 7, end: 9 } });
  });

  it("reads the whole object with its size from Content-Length", async () => {
    const send = vi.spyOn(S3Client.prototype, "send").mockResolvedValue({
      Body: bodyOf([0, 1, 2]),
      ContentType: "audio/webm",
      ContentLength: 3,
    } as never);

    const stored = await createS3AudioStorage(r2Config).read("lectures/abc/0003.webm");

    expect(send.mock.calls[0]![0].input).not.toHaveProperty("Range", expect.anything());
    expect(stored).toMatchObject({ contentType: "audio/webm", size: 3, range: null });
  });

  it("returns null for a missing key", async () => {
    vi.spyOn(S3Client.prototype, "send").mockRejectedValue(
      new NoSuchKey({ message: "The specified key does not exist.", $metadata: { httpStatusCode: 404 } }),
    );

    await expect(createS3AudioStorage(r2Config).read("lectures/abc/missing.webm")).resolves.toBeNull();
  });

  it("rejects a range past the end with the object size", async () => {
    const send = vi
      .spyOn(S3Client.prototype, "send")
      .mockRejectedValueOnce(
        new S3ServiceException({
          name: "InvalidRange",
          $fault: "client",
          message: "The requested range is not satisfiable",
          $metadata: { httpStatusCode: 416 },
        }),
      )
      .mockResolvedValueOnce({ ContentLength: 10 } as never);

    const read = createS3AudioStorage(r2Config).read("lectures/abc/0003.webm", { start: 10 });

    await expect(read).rejects.toBeInstanceOf(UnsatisfiableRangeError);
    await expect(read).rejects.toMatchObject({ size: 10 });
    expect(send.mock.calls[1]![0]).toBeInstanceOf(HeadObjectCommand);
  });
});
