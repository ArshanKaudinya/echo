import type { HomeLanguage } from "@/contracts/enums";

export type SpeechLanguage = HomeLanguage | "en";

/** Languages written in each Indian script, the most widely spoken first. Latin-script text, Hinglish included, is read as English. */
const SCRIPT_LANGUAGES: readonly { script: RegExp; languages: readonly [HomeLanguage, ...HomeLanguage[]] }[] = [
  { script: /\p{Script=Devanagari}/gu, languages: ["hi", "mr"] },
  { script: /\p{Script=Bengali}/gu, languages: ["bn"] },
  { script: /\p{Script=Tamil}/gu, languages: ["ta"] },
  { script: /\p{Script=Telugu}/gu, languages: ["te"] },
  { script: /\p{Script=Kannada}/gu, languages: ["kn"] },
  { script: /\p{Script=Gujarati}/gu, languages: ["gu"] },
];

/**
 * The language to speak text in: that of the Indian script used most in it, English when there is none. A script
 * shared by several languages, like Devanagari for Hindi and Marathi, is read in the student's home language if it is one of them.
 */
export function speechLanguageOf(text: string, homeLanguage: HomeLanguage | null): SpeechLanguage {
  let best: { languages: readonly [HomeLanguage, ...HomeLanguage[]]; characters: number } | null = null;
  for (const { script, languages } of SCRIPT_LANGUAGES) {
    const characters = text.match(script)?.length ?? 0;
    if (characters > (best?.characters ?? 0)) best = { languages, characters };
  }
  if (!best) return "en";
  return homeLanguage && best.languages.includes(homeLanguage) ? homeLanguage : best.languages[0];
}

export function speechTagOf(language: SpeechLanguage): string {
  return `${language}-IN`;
}

/** A voice for the exact language, else one sharing its primary language, else null. */
export function pickVoice<Voice extends { lang: string }>(voices: readonly Voice[], language: string): Voice | null {
  const wanted = normalizeLanguageTag(language);
  const primary = wanted.split("-")[0];
  return (
    voices.find((voice) => normalizeLanguageTag(voice.lang) === wanted) ??
    voices.find((voice) => normalizeLanguageTag(voice.lang).split("-")[0] === primary) ??
    null
  );
}

/** Android reports tags like "hi_IN". */
function normalizeLanguageTag(tag: string): string {
  return tag.replace("_", "-").toLowerCase();
}
