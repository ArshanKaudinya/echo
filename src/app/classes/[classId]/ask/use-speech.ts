import { useCallback, useEffect, useRef, useState } from "react";
import { pickVoice, speechLanguageOf } from "./speech-language";

/** Speaks one text at a time; `speakingKey` names what is being spoken. */
export function useSpeech() {
  const [speakingKey, setSpeakingKey] = useState<string | null>(null);
  const current = useRef<SpeechSynthesisUtterance | null>(null);

  useEffect(() => {
    if (!("speechSynthesis" in window)) return;
    const synth = window.speechSynthesis;
    const loadVoices = () => synth.getVoices();
    loadVoices();
    synth.addEventListener("voiceschanged", loadVoices);
    return () => {
      synth.removeEventListener("voiceschanged", loadVoices);
      synth.cancel();
    };
  }, []);

  const stop = useCallback(() => {
    current.current = null;
    setSpeakingKey(null);
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  }, []);

  const speak = useCallback((key: string, text: string) => {
    if (!("speechSynthesis" in window)) return;
    const synth = window.speechSynthesis;
    synth.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    const language = speechLanguageOf(text);
    utterance.lang = language;
    utterance.voice = pickVoice(synth.getVoices(), language);
    const finish = () => {
      if (current.current !== utterance) return;
      current.current = null;
      setSpeakingKey(null);
    };
    utterance.addEventListener("end", finish);
    utterance.addEventListener("error", finish);

    current.current = utterance;
    setSpeakingKey(key);
    synth.speak(utterance);
  }, []);

  return { speakingKey, speak, stop };
}
