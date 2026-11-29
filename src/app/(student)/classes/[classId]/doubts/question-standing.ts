import type { MyQuestion } from "@/contracts/student";

/** Where a student's question stands for them: "still unclear" is private, "in class doubts" is shared without their name. */
export type QuestionStanding = "answered" | "understood" | "stillUnclear" | "inClassDoubts" | "takenUp";

export function questionStanding({ status, sharedWithClass }: Pick<MyQuestion, "status" | "sharedWithClass">): QuestionStanding {
  if (status === "cleared") return "takenUp";
  if (sharedWithClass) return "inClassDoubts";
  if (status === "resolved") return "understood";
  if (status === "unclear") return "stillUnclear";
  return "answered";
}

export const standingLabel = {
  answered: "statusAnswered",
  understood: "statusUnderstood",
  stillUnclear: "statusStillUnclear",
  inClassDoubts: "statusInClassDoubts",
  takenUp: "statusTakenUp",
} as const satisfies Record<QuestionStanding, string>;
