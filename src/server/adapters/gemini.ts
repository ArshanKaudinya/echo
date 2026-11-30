import "server-only";
import { GoogleGenAI } from "@google/genai";
import type {
  AdapterResult,
  ChatMessage,
  Completion,
  CompletionRequest,
  EmbeddingPurpose,
  Embeddings,
  LanguageModel,
} from "@/contracts/adapters";
import { EMBEDDING_DIMENSIONS } from "@/contracts/enums";
import type { Deadline } from "@/server/deadline";
import { readEnv } from "@/server/env";
import { describeError, keyNotSet, providerError } from "./failures";

const API_KEY_ENV = "GEMINI_API_KEY";
const DEFAULT_CHAT_MODEL = "gemini-3.5-flash-lite";
const DEFAULT_EMBEDDINGS_MODEL = "gemini-embedding-2";
const DEFAULT_THINKING_LEVEL = "low";
const THINKING_LEVELS = ["minimal", "low", "medium", "high", "xhigh"] as const;
type ThinkingLevel = (typeof THINKING_LEVELS)[number];
const REQUEST_TIMEOUT_MS = 30_000;
/** Gemini's free tier answers 429 and 503 under load; each delay is one more try, with up to half again as jitter. */
const RETRY_DELAYS_MS = [400, 1_200];
const RETRYABLE_STATUSES = new Set([429, 503]);
/** A retry starts only if at least this long is left before the deadline once its delay is over. */
const RETRY_MIN_REMAINING_MS = 5_000;
/** Gemini Embedding 2 merges a multi-input request into one vector, so each text is its own request. */
const EMBEDDING_CONCURRENCY = 4;

export function createGeminiLanguageModel(deadline: Deadline): LanguageModel {
  return {
    isConfigured: () => readEnv(API_KEY_ENV) !== undefined,
    complete: (request) => complete(request, deadline),
  };
}

export function createGeminiEmbeddings(deadline: Deadline): Embeddings {
  return {
    isConfigured: () => readEnv(API_KEY_ENV) !== undefined,
    embed: (texts, purpose) => embed(texts, purpose, deadline),
  };
}

function createClient(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
    httpOptions: { timeout: REQUEST_TIMEOUT_MS },
  });
}

async function complete(request: CompletionRequest, deadline: Deadline): Promise<AdapterResult<Completion>> {
  const apiKey = readEnv(API_KEY_ENV);
  if (!apiKey) return keyNotSet(API_KEY_ENV);

  const thinkingLevel = readEnv("GEMINI_THINKING_LEVEL") ?? DEFAULT_THINKING_LEVEL;
  if (!isThinkingLevel(thinkingLevel)) {
    return providerError(`GEMINI_THINKING_LEVEL must be one of: ${THINKING_LEVELS.join(", ")}.`);
  }

  try {
    const client = createClient(apiKey);
    const interaction = await withRetry(
      (signal) =>
        client.interactions.create(
          {
            model: readEnv("GEMINI_CHAT_MODEL") ?? DEFAULT_CHAT_MODEL,
            system_instruction: request.instructions,
            input: request.messages.map(toStep),
            generation_config: {
              max_output_tokens: request.maxOutputTokens,
              thinking_level: thinkingLevel,
            },
            response_format: request.jsonSchema && {
              type: "text",
              mime_type: "application/json",
              schema: request.jsonSchema,
            },
            store: false,
          },
          { signal, maxRetries: 0 },
        ),
      deadline,
    );

    if (interaction.status !== "completed") {
      const detail = interaction.errors
        ?.map((error) => error.message)
        .filter(Boolean)
        .join("; ");
      return providerError(`Gemini interaction ${interaction.status}: ${detail || "no detail"}`);
    }
    if (!interaction.output_text) return providerError("Gemini returned no text.");
    return { ok: true, value: { text: interaction.output_text } };
  } catch (error) {
    return providerError(describeGeminiError(error));
  }
}

async function embed(
  texts: readonly string[],
  purpose: EmbeddingPurpose,
  deadline: Deadline,
): Promise<AdapterResult<number[][]>> {
  const apiKey = readEnv(API_KEY_ENV);
  if (!apiKey) return keyNotSet(API_KEY_ENV);
  if (texts.length === 0) return { ok: true, value: [] };

  const client = createClient(apiKey);
  const model = readEnv("GEMINI_EMBEDDINGS_MODEL") ?? DEFAULT_EMBEDDINGS_MODEL;

  try {
    const vectors = await mapWithConcurrency(texts, EMBEDDING_CONCURRENCY, async (text) => {
      const response = await withRetry(
        (abortSignal) =>
          client.models.embedContent({
            model,
            contents: formatForRetrieval(text, purpose),
            config: {
              outputDimensionality: EMBEDDING_DIMENSIONS,
              abortSignal,
            },
          }),
        deadline,
      );
      return response.embeddings?.[0]?.values ?? [];
    });

    const wrongLength = vectors.find((vector) => vector.length !== EMBEDDING_DIMENSIONS);
    if (wrongLength) {
      return providerError(
        `Gemini returned a ${wrongLength.length}-dimension embedding; expected ${EMBEDDING_DIMENSIONS}.`,
      );
    }
    return { ok: true, value: vectors };
  } catch (error) {
    return providerError(describeGeminiError(error));
  }
}

/** The asymmetric question-answering format Google recommends for text retrieval with Gemini Embedding 2. */
function formatForRetrieval(text: string, purpose: EmbeddingPurpose): string {
  return purpose === "query" ? `task: question answering | query: ${text}` : `title: none | text: ${text}`;
}

function toStep({ role, content }: ChatMessage) {
  return {
    type: role === "user" ? ("user_input" as const) : ("model_output" as const),
    content: [{ type: "text" as const, text: content }],
  };
}

/** Runs at most `limit` calls at once, keeps input order, and starts no new call after one fails. */
async function mapWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  run: (item: T) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let nextIndex = 0;
  let failed = false;

  async function worker(): Promise<void> {
    while (!failed && nextIndex < items.length) {
      const index = nextIndex++;
      try {
        results[index] = await run(items[index]!);
      } catch (error) {
        failed = true;
        throw error;
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

async function withRetry<T>(call: (abortSignal: AbortSignal) => Promise<T>, deadline: Deadline): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await call(deadline.signal(REQUEST_TIMEOUT_MS));
    } catch (error) {
      const baseDelayMs = RETRY_DELAYS_MS[attempt];
      const status = httpStatusOf(error);
      if (baseDelayMs === undefined || status === undefined || !RETRYABLE_STATUSES.has(status)) throw error;
      const delayMs = baseDelayMs * (1 + Math.random() / 2);
      if (deadline.remainingMs() < delayMs + RETRY_MIN_REMAINING_MS) throw error;
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}

function isThinkingLevel(value: string): value is ThinkingLevel {
  return (THINKING_LEVELS as readonly string[]).includes(value);
}

/**
 * The SDK throws `ApiError` from model calls and an unexported `APIError` from interactions; both carry a numeric
 * `status`. Gemini reports a bad key as 400 INVALID_ARGUMENT, so key errors are matched by message as well.
 */
function describeGeminiError(error: unknown): string {
  const status = httpStatusOf(error);
  if (status === undefined) return `Gemini request failed: ${describeError(error)}`;
  const keyRejected = status === 401 || status === 403 || (status === 400 && /api key/i.test(describeError(error)));
  if (keyRejected) return `Gemini rejected ${API_KEY_ENV} (HTTP ${status}).`;
  return `Gemini request failed (HTTP ${status}): ${describeError(error)}`;
}

function httpStatusOf(error: unknown): number | undefined {
  if (!(error instanceof Error) || !("status" in error)) return undefined;
  return typeof error.status === "number" ? error.status : undefined;
}
