import { z } from "zod";
import { Id, IsoDateTime } from "./common";
import { Faq } from "./faqs";

/** Doubts are anonymous: no response ever identifies an author, only whether the viewer posted it. */
export const Doubt = z.object({
  id: Id,
  text: z.string(),
  meTooCount: z.number().int().nonnegative(),
  meTooByMe: z.boolean(),
  postedByMe: z.boolean(),
  createdAt: IsoDateTime,
});
export type Doubt = z.infer<typeof Doubt>;

export const PinnedFaq = Faq.extend({ lectureTopic: z.string() });
export type PinnedFaq = z.infer<typeof PinnedFaq>;

/** GET /api/classes/[classId]/doubts — ranked by "Me too" count, with approved FAQs pinned */
export const DoubtWallResponse = z.object({
  pinnedFaqs: z.array(PinnedFaq),
  doubts: z.array(Doubt),
});
export type DoubtWallResponse = z.infer<typeof DoubtWallResponse>;

/** POST /api/classes/[classId]/doubts (student) — posts one of the student's own new questions; its text is copied */
export const PostDoubtRequest = z.object({ questionId: Id });
export type PostDoubtRequest = z.infer<typeof PostDoubtRequest>;

export const DoubtResponse = z.object({ doubt: Doubt });
export type DoubtResponse = z.infer<typeof DoubtResponse>;

/** PUT and DELETE /api/doubts/[doubtId]/me-too (student) → DoubtResponse */
/** DELETE /api/doubts/[doubtId] (teacher) → 204 */
