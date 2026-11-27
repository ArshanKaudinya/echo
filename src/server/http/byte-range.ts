import type { ByteRange } from "@/contracts/adapters";

const SINGLE_BYTE_RANGE = /^bytes=(\d+)-(\d*)$/i;

/**
 * Parses `bytes=start-end` and `bytes=start-`. Suffix, multi-part and invalid ranges resolve
 * null, and RFC 9110 lets the server ignore them and send the whole object.
 */
export function parseByteRange(header: string | null): ByteRange | null {
  const match = header?.trim().match(SINGLE_BYTE_RANGE);
  if (!match) return null;

  const [, startText, endText] = match;
  const start = Number(startText);
  if (!Number.isSafeInteger(start)) return null;
  if (!endText) return { start };

  const end = Number(endText);
  if (!Number.isSafeInteger(end) || end < start) return null;
  return { start, end };
}
