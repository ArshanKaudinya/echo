import { z } from "zod";
import { INSIGHT_BUCKET_MINUTES } from "./enums";
import { Id } from "./common";
import { Faq } from "./faqs";

export const DoubtBucket = z.object({
  startMs: z.number().int().nonnegative(),
  doubtCount: z.number().int().nonnegative(),
});
export type DoubtBucket = z.infer<typeof DoubtBucket>;

/** GET /api/lectures/[lectureId]/insights (teacher) */
export const LectureInsightsResponse = z.object({
  lectureId: Id,
  bucketMinutes: z.literal(INSIGHT_BUCKET_MINUTES),
  buckets: z.array(DoubtBucket),
  faqs: z.array(Faq),
});
export type LectureInsightsResponse = z.infer<typeof LectureInsightsResponse>;
