import "server-only";
import type { ByteRange } from "@/contracts/adapters";

const CONTENT_RANGE = /^bytes (\d+)-(\d+)\/(\d+)$/;

/** The caller built a malformed range; parse the Range header before calling storage. */
export class InvalidByteRangeError extends Error {
  override readonly name = "InvalidByteRangeError";

  constructor(range: ByteRange) {
    super(`Invalid byte range ${JSON.stringify(range)}: expected integers with 0 <= start <= end.`);
  }
}

/** The range starts at or past the end of the object; answer HTTP 416 reporting `size` in Content-Range. */
export class UnsatisfiableRangeError extends Error {
  override readonly name = "UnsatisfiableRangeError";

  constructor(readonly size: number) {
    super(`Byte range starts beyond the end of a ${size}-byte object.`);
  }
}

export function assertWellFormedRange(range: ByteRange): void {
  const startIsValid = Number.isSafeInteger(range.start) && range.start >= 0;
  const endIsValid =
    range.end === undefined || (Number.isSafeInteger(range.end) && range.end >= range.start);
  if (!startIsValid || !endIsValid) throw new InvalidByteRangeError(range);
}

/** Clamps the end to the last byte, as HTTP does for ranges that overrun the object. */
export function resolveRange(range: ByteRange, size: number): Required<ByteRange> {
  assertWellFormedRange(range);
  if (range.start >= size) throw new UnsatisfiableRangeError(size);
  const lastByte = size - 1;
  return { start: range.start, end: Math.min(range.end ?? lastByte, lastByte) };
}

export function rangeHeader(range: ByteRange): string {
  return `bytes=${range.start}-${range.end ?? ""}`;
}

export function parseContentRange(
  header: string | null | undefined,
): { range: Required<ByteRange>; size: number } | null {
  const match = header?.match(CONTENT_RANGE);
  if (!match) return null;
  const [, start, end, size] = match.map(Number);
  if (start === undefined || end === undefined || size === undefined) return null;
  return { range: { start, end }, size };
}
