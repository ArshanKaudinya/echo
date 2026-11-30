import { z } from "zod";
import { Id } from "./common";

/** One sentence-sized line of a lecture transcript; times are from the start of the lecture. */
export const TranscriptLine = z.object({
  id: Id,
  startMs: z.number().int().nonnegative(),
  endMs: z.number().int().nonnegative(),
  text: z.string(),
});
export type TranscriptLine = z.infer<typeof TranscriptLine>;

/** A pointer to a line, enough to seek to it and label it. */
export const LineRef = z.object({
  id: Id,
  startMs: z.number().int().nonnegative(),
  text: z.string(),
});
export type LineRef = z.infer<typeof LineRef>;

/**
 * How often students asked about a line: each question about the lecture counts once, at its context line when it has
 * one, otherwise at its cited line; a follow-up asking for a simpler explanation doesn't count again. Students and
 * teachers see the same numbers.
 */
export const LineAskCount = z.number().int().nonnegative();

/** One stored audio file; together the chunks cover the lecture's timeline in order. */
export const AudioChunk = z.object({
  segmentId: Id,
  startMs: z.number().int().nonnegative(),
  endMs: z.number().int().nonnegative(),
  audioUrl: z.string(),
});
export type AudioChunk = z.infer<typeof AudioChunk>;
