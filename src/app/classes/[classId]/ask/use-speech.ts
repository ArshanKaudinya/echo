import { useCallback, useEffect, useRef, useState } from "react";
import type { HomeLanguage } from "@/contracts/enums";
import { pickVoice, speechLanguageOf, speechTagOf, type SpeechLanguage } from "./speech-language";

/** A voice that hasn't started by then never will: some phones accept an utterance they have no voice for and stay silent. */
const VOICE_START_TIMEOUT_MS = 2_000;

/** Errors from our own cancel(), which say nothing about whether a voice exists. */
const CANCELLATION_ERRORS = new Set(["canceled", "interrupted"]);

/** iOS only lets speech start from a user gesture until it has spoken once. */
const UNLOCKING_GESTURES = ["pointerup", "touchend", "keydown"] as const;

/**
 * Speaks texts one after another, each in the language its script calls for; `speakingKey` names what is being spoken.
 * A language with no working voice is skipped for the rest of the session and listed in `voiceless`.
 */
export function useSpeech(homeLanguage: HomeLanguage | null) {
  const [speakingKey, setSpeakingKey] = useState<string | null>(null);
  const [voiceless, setVoiceless] = useState<ReadonlySet<SpeechLanguage>>(new Set());
  const voicelessLanguages = useRef(new Set<SpeechLanguage>());
  const run = useRef(0);

  const stop = useCallback(() => {
    run.current++;
    setSpeakingKey(null);
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  }, []);

  useEffect(() => {
    if (!("speechSynthesis" in window)) return;
    const synth = window.speechSynthesis;
    const loadVoices = () => synth.getVoices();
    loadVoices();
    synth.addEventListener("voiceschanged", loadVoices);

    const unlock = () => {
      synth.speak(new SpeechSynthesisUtterance(""));
      for (const gesture of UNLOCKING_GESTURES) document.removeEventListener(gesture, unlock, true);
    };
    for (const gesture of UNLOCKING_GESTURES) document.addEventListener(gesture, unlock, true);

    return () => {
      synth.removeEventListener("voiceschanged", loadVoices);
      for (const gesture of UNLOCKING_GESTURES) document.removeEventListener(gesture, unlock, true);
      stop();
    };
  }, [stop]);

  const markVoiceless = useCallback((language: SpeechLanguage) => {
    voicelessLanguages.current.add(language);
    setVoiceless(new Set(voicelessLanguages.current));
  }, []);

  const speak = useCallback(
    (key: string, texts: readonly string[]) => {
      if (!("speechSynthesis" in window)) {
        for (const text of texts) markVoiceless(speechLanguageOf(text, homeLanguage));
        return;
      }
      const synth = window.speechSynthesis;
      synth.cancel();
      const thisRun = ++run.current;
      setSpeakingKey(key);

      const speakFrom = (index: number): void => {
        if (thisRun !== run.current) return;
        const text = texts[index];
        if (text === undefined) {
          setSpeakingKey(null);
          return;
        }
        const next = (): void => speakFrom(index + 1);
        const language = speechLanguageOf(text, homeLanguage);
        if (voicelessLanguages.current.has(language)) {
          next();
          return;
        }

        const voices = synth.getVoices();
        const voice = pickVoice(voices, speechTagOf(language));
        if (voices.length > 0 && !voice) {
          markVoiceless(language);
          next();
          return;
        }

        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = speechTagOf(language);
        utterance.voice = voice;
        let finished = false;
        const finish = (hasVoice: boolean) => {
          if (finished) return;
          finished = true;
          clearTimeout(startTimeout);
          if (!hasVoice && thisRun === run.current) markVoiceless(language);
          next();
        };
        const startTimeout = setTimeout(() => {
          if (thisRun === run.current) synth.cancel();
          finish(false);
        }, VOICE_START_TIMEOUT_MS);
        utterance.addEventListener("start", () => clearTimeout(startTimeout));
        utterance.addEventListener("end", () => finish(true));
        utterance.addEventListener("error", (event) => finish(CANCELLATION_ERRORS.has(event.error)));
        synth.speak(utterance);
      };
      speakFrom(0);
    },
    [homeLanguage, markVoiceless],
  );

  return { speakingKey, voiceless, speak, stop };
}
