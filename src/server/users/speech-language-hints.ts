import type { AnswerLanguage, SpeechHintLanguage } from "@/contracts/enums";

const HINTS_BY_ANSWER_LANGUAGE: Record<AnswerLanguage, readonly SpeechHintLanguage[]> = {
  en: [],
  hinglish: ["hi"],
  hi: ["hi"],
};

/** The languages a student is likely to speak a question in, inferred from the language they want answers in. */
export function speechLanguageHints(answerLanguage: AnswerLanguage): readonly SpeechHintLanguage[] {
  return HINTS_BY_ANSWER_LANGUAGE[answerLanguage];
}
