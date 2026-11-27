import { z } from "zod";
import { Id, IsoDateTime } from "./common";
import { Faq } from "./faqs";

/** Doubts are anonymous: the author is never part of any response. */
export const Doubt = z.object({
  id: Id,
  text: z.string(),
  meTooCount: z.number().int().nonnegative(),
  meTooByMe: z.boolean(),
  createdAt: IsoDateTime,
});
export type Doubt = z.infer<typeof Doubt>;

/** GET /api/classes/[classId]/doubts — ranked by "Me too" count, with approved FAQs pinned */
export const DoubtWallResponse = z.object({
  pinnedFaqs: z.array(Faq),
  doubts: z.array(Doubt),
});
export type DoubtWallResponse = z.infer<typeof DoubtWallResponse>;

/** POST /api/classes/[classId]/doubts (student) */
export const PostDoubtRequest = z.object({
  questionId: Id.nullable(),
  text: z.string().trim().min(1).max(1000),
});
export type PostDoubtRequest = z.infer<typeof PostDoubtRequest>;

export const DoubtResponse = z.object({ doubt: Doubt });
export type DoubtResponse = z.infer<typeof DoubtResponse>;

/** PUT /api/doubts/[doubtId]/me-too and DELETE /api/doubts/[doubtId]/me-too (student) → DoubtResponse */
