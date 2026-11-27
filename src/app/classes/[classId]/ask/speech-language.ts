const SCRIPT_SPEECH_LANGUAGES = [
  { script: /\p{Script=Devanagari}/gu, language: "hi-IN" },
  { script: /\p{Script=Bengali}/gu, language: "bn-IN" },
  { script: /\p{Script=Tamil}/gu, language: "ta-IN" },
  { script: /\p{Script=Telugu}/gu, language: "te-IN" },
  { script: /\p{Script=Kannada}/gu, language: "kn-IN" },
  { script: /\p{Script=Gujarati}/gu, language: "gu-IN" },
] as const;

const DEFAULT_SPEECH_LANGUAGE = "en-IN";

/** The speech language for the Indian script used most in the text; English (India) when there is none. */
export function speechLanguageOf(text: string): string {
  let best = { language: DEFAULT_SPEECH_LANGUAGE, characters: 0 };
  for (const { script, language } of SCRIPT_SPEECH_LANGUAGES) {
    const characters = text.match(script)?.length ?? 0;
    if (characters > best.characters) best = { language, characters };
  }
  return best.language;
}

/** A voice for the exact language, else one sharing its primary language, else null for the browser default. */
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
