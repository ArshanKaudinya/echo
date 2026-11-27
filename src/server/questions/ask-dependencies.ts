import "server-only";
import { getEmbeddings, getLanguageModel } from "@/server/adapters";
import type { AskDependencies } from "./ask-service";
import { findQuestionThread, logQuestion, saveTextbookAnswer } from "./question-log";
import { findNearestPublishedSegments } from "./retrieval";

export function askDependencies(): AskDependencies {
  return {
    embeddings: getEmbeddings(),
    languageModel: getLanguageModel(),
    findNearestSegments: findNearestPublishedSegments,
    findQuestionThread,
    logQuestion,
    saveTextbookAnswer,
  };
}
