import { z } from "zod";
import { FAQ_STATUSES } from "./enums";
import { Id, IsoDateTime } from "./common";

export const Faq = z.object({
  id: Id,
  lectureId: Id,
  question: z.string(),
  answer: z.string(),
  status: z.enum(FAQ_STATUSES),
  askedCount: z.number().int().nonnegative(),
  approvedAt: IsoDateTime.nullable(),
});
export type Faq = z.infer<typeof Faq>;

/** POST /api/lectures/[lectureId]/faqs/draft (teacher) — drafts FAQs from the lecture's top doubts */
export const DraftFaqsResponse = z.object({ faqs: z.array(Faq) });
export type DraftFaqsResponse = z.infer<typeof DraftFaqsResponse>;

/** PATCH /api/faqs/[faqId] (teacher) — "Edit" */
export const UpdateFaqRequest = z
  .object({
    question: z.string().trim().min(1).max(500),
    answer: z.string().trim().min(1).max(2000),
  })
  .partial()
  .refine((body) => body.question !== undefined || body.answer !== undefined, "Nothing to update");
export type UpdateFaqRequest = z.infer<typeof UpdateFaqRequest>;

/** POST /api/faqs/[faqId]/approve (teacher) — "Approve" pins it to the Doubt Wall */
export const FaqResponse = z.object({ faq: Faq });
export type FaqResponse = z.infer<typeof FaqResponse>;

/** DELETE /api/faqs/[faqId] (teacher) → 204 */
