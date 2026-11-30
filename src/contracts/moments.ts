import { z } from "zod";
import { Id } from "./common";
import { KEY_MOMENT_CLIP_MS } from "./enums";

export const KeyMomentTitle = z.string().trim().min(1).max(80);

const AtMs = z
  .number()
  .int()
  .nonnegative()
  .max(6 * 60 * 60 * 1000);

/**
 * A moment the teacher marked in a lecture. Marked while recording it has no title yet; students only ever see titled
 * moments, at most MAX_KEY_MOMENTS of them, as the lecture's "Start here".
 */
export const KeyMoment = z.object({
  id: Id,
  atMs: z.number().int().nonnegative(),
  title: z.string().nullable(),
});
export type KeyMoment = z.infer<typeof KeyMoment>;

/** A titled moment, as students see it. */
export const StartHereMoment = KeyMoment.extend({ title: z.string() });
export type StartHereMoment = z.infer<typeof StartHereMoment>;

/** POST /api/lectures/[lectureId]/moments (teacher, any status) → KeyMomentResponse. A 4th titled moment → 409. */
export const CreateKeyMomentRequest = z.object({
  atMs: AtMs,
  title: KeyMomentTitle.nullable(),
});
export type CreateKeyMomentRequest = z.infer<typeof CreateKeyMomentRequest>;

/** PATCH /api/lectures/[lectureId]/moments/[momentId] (teacher) → KeyMomentResponse; DELETE → 204 */
export const UpdateKeyMomentRequest = z.object({ title: KeyMomentTitle });
export type UpdateKeyMomentRequest = z.infer<typeof UpdateKeyMomentRequest>;

export const KeyMomentResponse = z.object({ moment: KeyMoment });
export type KeyMomentResponse = z.infer<typeof KeyMomentResponse>;

export type MomentClip = { startMs: number; endMs: number };

/**
 * What a moment plays: from it to the next later titled moment, or KEY_MOMENT_CLIP_MS at most. Students only ever see
 * titled moments, so an untitled one never ends a clip, and the teacher's preview plays what students will hear.
 */
export function keyMomentClip(
  moment: KeyMoment,
  moments: readonly KeyMoment[],
): MomentClip {
  const capMs = moment.atMs + KEY_MOMENT_CLIP_MS;
  const nextTitledMs = moments
    .filter((other) => other.title !== null && other.atMs > moment.atMs)
    .reduce((earliest, other) => Math.min(earliest, other.atMs), capMs);
  return { startMs: moment.atMs, endMs: nextTitledMs };
}
