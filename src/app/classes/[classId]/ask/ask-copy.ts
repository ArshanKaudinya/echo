import type { FollowUpKind } from "@/contracts/enums";

export const NOT_HEARD_LINE = "I couldn't hear that clearly. Hold the phone closer and try again.";
export const NOT_COVERED_LINE = "This wasn't covered in class. Shall I answer from the textbook?";
export const DECLINED_TEXTBOOK_LINE = "Okay, no problem.";
export const NOT_FROM_CLASS_BADGE = "Not from class";

export const FOLLOW_UP_LABELS: Record<FollowUpKind, string> = {
  simpler: "Explain it more simply",
  example: "Give me an example",
  deeper: "Go deeper",
};
