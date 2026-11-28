import type { AnswerLanguage, HomeLanguage } from "@/contracts/enums";

const HINTS_BY_ANSWER_LANGUAGE: Record<AnswerLanguage, readonly HomeLanguage[]> = {
  en: [],
  hinglish: ["hi"],
  hi: ["hi"],
};

/** The languages a student is likely to speak a question in, inferred from the language they want answers in. */
export function speechLanguageHints(answerLanguage: AnswerLanguage): readonly HomeLanguage[] {
  return HINTS_BY_ANSWER_LANGUAGE[answerLanguage];
}
