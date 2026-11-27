import "server-only";
import type { Embeddings, LanguageModel, SpeechToText } from "@/contracts/adapters";
import { deepgramSpeechToText } from "./deepgram";
import { openAIEmbeddings, openAILanguageModel } from "./openai";

export function getSpeechToText(): SpeechToText {
  return deepgramSpeechToText;
}

export function getLanguageModel(): LanguageModel {
  return openAILanguageModel;
}

export function getEmbeddings(): Embeddings {
  return openAIEmbeddings;
}
