import "server-only";
import type { Embeddings, LanguageModel, SpeechToText } from "@/contracts/adapters";
import { deepgramSpeechToText } from "./deepgram";
import { geminiEmbeddings, geminiLanguageModel } from "./gemini";

export function getSpeechToText(): SpeechToText {
  return deepgramSpeechToText;
}

export function getLanguageModel(): LanguageModel {
  return geminiLanguageModel;
}

export function getEmbeddings(): Embeddings {
  return geminiEmbeddings;
}
