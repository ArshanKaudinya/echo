import "server-only";
import { formatServerTiming } from "@/server/http/server-timing";
import { getEmbeddings, getLanguageModel } from "@/server/adapters";
import type { AskDependencies } from "./ask-service";
import { findQuestionThread, logQuestion, saveTextbookAnswer } from "./question-log";
import { findNearestPublishedSegments } from "./retrieval";
import { findRelevantTeacherAnswers } from "./teacher-answers";

export function askDependencies(): AskDependencies {
  const embeddings = getEmbeddings();
  const languageModel = getLanguageModel();
  return {
    embeddings: { embed: (texts, purpose) => embeddings.embed(texts, purpose) },
    languageModel: { complete: (request) => languageModel.complete(request) },
    findNearestSegments: findNearestPublishedSegments,
    findRelevantTeacherAnswers,
    findQuestionThread,
    logQuestion,
    saveTextbookAnswer,
  };
}

type AskPhase = "embed" | "retrieve" | "llm";

/**
 * The ask dependencies, timed for a `Server-Timing` header. Each phase reports the wall-clock span from its first
 * start to its last end, so the two lookups retrieval runs in parallel count once.
 */
export function timedAskDependencies(): { deps: AskDependencies; serverTiming(totalMs: number): string } {
  const spans = new Map<AskPhase, { start: number; end: number }>();
  const timed =
    <Args extends unknown[], Result>(phase: AskPhase, work: (...args: Args) => Promise<Result>) =>
    async (...args: Args): Promise<Result> => {
      const start = performance.now();
      try {
        return await work(...args);
      } finally {
        const span = spans.get(phase);
        spans.set(phase, { start: Math.min(span?.start ?? start, start), end: performance.now() });
      }
    };

  const deps = askDependencies();
  return {
    deps: {
      ...deps,
      embeddings: { embed: timed("embed", deps.embeddings.embed) },
      languageModel: { complete: timed("llm", deps.languageModel.complete) },
      findNearestSegments: timed("retrieve", deps.findNearestSegments),
      findRelevantTeacherAnswers: timed("retrieve", deps.findRelevantTeacherAnswers),
    },
    serverTiming: (totalMs) =>
      formatServerTiming({
        ...Object.fromEntries([...spans].map(([phase, { start, end }]) => [phase, end - start])),
        total: totalMs,
      }),
  };
}
