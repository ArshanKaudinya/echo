import "server-only";
import type { Embeddings, LanguageModel, SpeechToText } from "@/contracts/adapters";
import { NO_DEADLINE, type Deadline } from "@/server/deadline";
import { createDeepgramSpeechToText } from "./deepgram";
import { createGeminiEmbeddings, createGeminiLanguageModel } from "./gemini";

export function getSpeechToText(deadline: Deadline = NO_DEADLINE): SpeechToText {
  return createDeepgramSpeechToText(deadline);
}

export function getLanguageModel(deadline: Deadline = NO_DEADLINE): LanguageModel {
  return createGeminiLanguageModel(deadline);
}

export function getEmbeddings(deadline: Deadline = NO_DEADLINE): Embeddings {
  return createGeminiEmbeddings(deadline);
}
