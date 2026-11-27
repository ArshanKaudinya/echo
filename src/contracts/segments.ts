import { z } from "zod";
import { Id } from "./common";

export const Segment = z.object({
  id: Id,
  lectureId: Id,
  position: z.number().int().nonnegative(),
  startMs: z.number().int().nonnegative(),
  endMs: z.number().int().nonnegative(),
  text: z.string(),
  audioUrl: z.string(),
});
export type Segment = z.infer<typeof Segment>;

export const TRANSCRIPTION_OUTCOMES = ["transcribed", "key_not_set", "failed"] as const;
export const TranscriptionOutcome = z.enum(TRANSCRIPTION_OUTCOMES);
export type TranscriptionOutcome = z.infer<typeof TranscriptionOutcome>;

/**
 * POST /api/lectures/[lectureId]/segments (teacher), multipart/form-data:
 * `audio` (file) plus these text fields.
 */
export const UploadSegmentFields = z.object({
  position: z.coerce.number().int().nonnegative(),
  startMs: z.coerce.number().int().nonnegative(),
  endMs: z.coerce.number().int().nonnegative(),
});
export type UploadSegmentFields = z.infer<typeof UploadSegmentFields>;

export const UploadSegmentResponse = z.object({
  segment: Segment,
  transcription: TranscriptionOutcome,
});
export type UploadSegmentResponse = z.infer<typeof UploadSegmentResponse>;

/** DELETE /api/segments/[segmentId] (teacher) → 204; deletes the row and its audio. */

/** GET /api/audio/[...key] streams stored audio, honouring HTTP Range requests. */
