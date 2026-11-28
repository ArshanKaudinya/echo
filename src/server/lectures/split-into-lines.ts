import type { TranscriptWord } from "@/contracts/adapters";
import type { TranscriptLine } from "@/contracts/lines";

export const MAX_LINE_MS = 12_000;
export const MAX_LINE_WORDS = 28;
const SENTENCE_END = /[.?!।]["'”’)\]]*$/u;

export type UnsavedLine = Omit<TranscriptLine, "id">;

type TimedWord = Pick<TranscriptWord, "text" | "startMs" | "endMs">;

type OpenLine = { startMs: number; endMs: number; words: string[] };

/** Word times are relative to the segment; line times are relative to the lecture. */
export function splitIntoLines({
  words,
  text,
  segmentStartMs,
  segmentEndMs,
}: {
  words: readonly TimedWord[];
  text: string;
  segmentStartMs: number;
  segmentEndMs: number;
}): UnsavedLine[] {
  const transcript = text.trim();
  if (transcript === "") return [];

  const spoken = words.map((word) => ({ ...word, text: word.text.trim() })).filter((word) => word.text !== "");
  if (spoken.length === 0) return [{ startMs: segmentStartMs, endMs: segmentEndMs, text: transcript }];

  const withinSegment = (offsetMs: number) =>
    Math.min(Math.max(segmentStartMs + Math.round(offsetMs), segmentStartMs), segmentEndMs);

  const lines: UnsavedLine[] = [];
  const close = (line: OpenLine) => lines.push({ startMs: line.startMs, endMs: line.endMs, text: line.words.join(" ") });

  let open: OpenLine | null = null;
  let previousEndMs = segmentStartMs;
  for (const word of spoken) {
    const startMs = Math.max(previousEndMs, withinSegment(word.startMs));
    const endMs = Math.max(startMs, withinSegment(word.endMs));
    previousEndMs = endMs;

    if (open && endMs - open.startMs > MAX_LINE_MS) {
      close(open);
      open = null;
    }
    open ??= { startMs, endMs, words: [] };
    open.words.push(word.text);
    open.endMs = endMs;

    if (SENTENCE_END.test(word.text) || open.words.length >= MAX_LINE_WORDS) {
      close(open);
      open = null;
    }
  }
  if (open) close(open);
  return lines;
}
