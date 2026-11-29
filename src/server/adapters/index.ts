import "server-only";
import type { Embeddings, LanguageModel, SpeechToText } from "@/contracts/adapters";
import { NO_DEADLINE, type Deadline } from "@/server/deadline";
import { createDeepgramSpeechToText } from "./deepgram";
import { createGeminiEmbeddings, geminiLanguageModel } from "./gemini";

export function getSpeechToText(deadline: Deadline = NO_DEADLINE): SpeechToText {
  return createDeepgramSpeechToText(deadline);
}

export function getLanguageModel(): LanguageModel {
  return geminiLanguageModel;
}

export function getEmbeddings(deadline: Deadline = NO_DEADLINE): Embeddings {
  return createGeminiEmbeddings(deadline);
}
