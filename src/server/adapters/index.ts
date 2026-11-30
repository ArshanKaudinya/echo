import "server-only";
import type { Embeddings, LanguageModel, SpeechToText } from "@/contracts/adapters";
import { NO_DEADLINE, type Deadline } from "@/server/deadline";
import { createDeepgramSpeechToText } from "./deepgram";
import { createGeminiEmbeddings, createGeminiLanguageModel } from "./gemini";
import { createSarvamSpeechToText } from "./sarvam";
import { speechToTextInOrder } from "./speech-to-text";

/** Sarvam Saaras first, for Indian classrooms; Deepgram Nova-3 when Sarvam fails or has no key. */
export function getSpeechToText(deadline: Deadline = NO_DEADLINE): SpeechToText {
  return speechToTextInOrder([
    {
      name: "Sarvam",
      keyEnv: "SARVAM_API_KEY",
      speechToText: createSarvamSpeechToText(deadline),
    },
    {
      name: "Deepgram",
      keyEnv: "DEEPGRAM_API_KEY",
      speechToText: createDeepgramSpeechToText(deadline),
    },
  ]);
}

export function getLanguageModel(deadline: Deadline = NO_DEADLINE): LanguageModel {
  return createGeminiLanguageModel(deadline);
}

export function getEmbeddings(deadline: Deadline = NO_DEADLINE): Embeddings {
  return createGeminiEmbeddings(deadline);
}
