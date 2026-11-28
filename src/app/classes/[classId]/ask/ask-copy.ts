import { HOME_LANGUAGE_NAMES, type FollowUpKind } from "@/contracts/enums";
import type { SpeechLanguage } from "./speech-language";

export const NOT_HEARD_LINE = "I couldn't hear that clearly. Hold the phone closer and try again.";
export const NOT_COVERED_LINE = "This wasn't covered in class. Shall I answer from the textbook?";
export const DECLINED_TEXTBOOK_LINE = "Okay, no problem.";
export const MISHEARD_LINE = "Sorry about that. Edit your question above, or hold the mic and ask again.";
export const SILENT_HOLD_LINE = "I'm listening. Just ask your question.";
export const QUEUED_OFFLINE_LINE = "We'll send this when you're back online.";

export const POST_DOUBT_PROMPT = "Shall I post this doubt anonymously on the class doubt wall?";
export const POSTED_DOUBT_LINE = "Posted. Classmates can tap “Me too” on the Doubt Wall.";
export const PRIVATE_DOUBT_LINE = "Okay, it stays private.";

export const NOT_FROM_CLASS_BADGE = "Not from class";
export const CHECKED_BY_TEACHER_BADGE = "Checked by your teacher";
export const TEACHER_ANSWER_BADGE = "Your teacher's answer";

export const FOLLOW_UP_LABELS: Record<FollowUpKind, string> = {
  simpler: "Explain it more simply",
  example: "Give me an example",
  deeper: "Go deeper",
};

const SPEECH_LANGUAGE_NAMES: Record<SpeechLanguage, string> = { en: "English", ...HOME_LANGUAGE_NAMES };

export function didYouMeanPrompt(candidates: readonly string[]): string {
  return `Did you mean ${candidates.slice(0, -1).join(", ")} or ${candidates.at(-1)}?`;
}

/** `day` as formatDayLongMonth gives it, e.g. "29 October". */
export function buildsOnLine(day: string): string {
  return `This builds on the ${day} class.`;
}

export function noVoiceLine(language: SpeechLanguage): string {
  return `There's no ${SPEECH_LANGUAGE_NAMES[language]} voice on this phone, so read Echo's answer below.`;
}
