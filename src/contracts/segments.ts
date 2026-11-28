import { z } from "zod";
import { TRANSCRIPTION_OUTCOMES } from "./enums";
import { Id } from "./common";
import { TranscriptLine } from "./lines";

export const TranscriptionOutcome = z.enum(TRANSCRIPTION_OUTCOMES);
export type TranscriptionOutcome = z.infer<typeof TranscriptionOutcome>;

export const Segment = z.object({
  id: Id,
  lectureId: Id,
  position: z.number().int().nonnegative(),
  startMs: z.number().int().nonnegative(),
  endMs: z.number().int().nonnegative(),
  /** Empty unless `transcription` is "transcribed". */
  text: z.string(),
  transcription: TranscriptionOutcome,
  audioUrl: z.string(),
});
export type Segment = z.infer<typeof Segment>;

/**
 * POST /api/lectures/[lectureId]/segments (teacher), multipart/form-data:
 * `audio` (file) plus these text fields.
 */
const MAX_LECTURE_MS = 6 * 60 * 60 * 1000;

export const UploadSegmentFields = z.object({
  position: z.coerce.number().int().nonnegative().max(MAX_LECTURE_MS / 1000),
  startMs: z.coerce.number().int().nonnegative().max(MAX_LECTURE_MS),
  endMs: z.coerce.number().int().nonnegative().max(MAX_LECTURE_MS),
});
export type UploadSegmentFields = z.infer<typeof UploadSegmentFields>;

export const UploadSegmentResponse = z.object({
  segment: Segment,
  transcription: TranscriptionOutcome,
  lines: z.array(TranscriptLine),
});
export type UploadSegmentResponse = z.infer<typeof UploadSegmentResponse>;

/** DELETE /api/segments/[segmentId] (teacher) → 204; deletes the row and its audio. */

/** GET /api/audio/[...key] streams stored audio, honouring HTTP Range requests. */
