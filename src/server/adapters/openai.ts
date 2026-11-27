import "server-only";
import OpenAI from "openai";
import type { ReasoningEffort } from "openai/resources/shared";
import type {
  AdapterResult,
  Completion,
  CompletionRequest,
  Embeddings,
  LanguageModel,
} from "@/contracts/adapters";
import { EMBEDDING_DIMENSIONS } from "@/contracts/enums";
import { readEnv } from "@/server/env";
import { describeError, keyNotSet, providerError } from "./failures";

const API_KEY_ENV = "OPENAI_API_KEY";
const REQUEST_TIMEOUT_MS = 60_000;
const MAX_RETRIES = 1;

const REASONING_EFFORTS = [
  "none",
  "minimal",
  "low",
  "medium",
  "high",
  "xhigh",
  "max",
] as const satisfies readonly NonNullable<ReasoningEffort>[];
type SupportedReasoningEffort = (typeof REASONING_EFFORTS)[number];

export const openAILanguageModel: LanguageModel = {
  isConfigured: () => readEnv(API_KEY_ENV) !== undefined,
  complete,
};

export const openAIEmbeddings: Embeddings = {
  isConfigured: () => readEnv(API_KEY_ENV) !== undefined,
  embed,
};

function createClient(apiKey: string): OpenAI {
  return new OpenAI({ apiKey, timeout: REQUEST_TIMEOUT_MS, maxRetries: MAX_RETRIES });
}

async function complete(request: CompletionRequest): Promise<AdapterResult<Completion>> {
  const apiKey = readEnv(API_KEY_ENV);
  if (!apiKey) return keyNotSet(API_KEY_ENV);

  const effort = readEnv("OPENAI_REASONING_EFFORT") ?? "none";
  if (!isReasoningEffort(effort)) {
    return providerError(`OPENAI_REASONING_EFFORT must be one of: ${REASONING_EFFORTS.join(", ")}.`);
  }

  try {
    const response = await createClient(apiKey).responses.create({
      model: readEnv("OPENAI_CHAT_MODEL") ?? "gpt-6-luna",
      instructions: request.instructions,
      input: request.messages.map(({ role, content }) => ({ role, content })),
      max_output_tokens: request.maxOutputTokens,
      reasoning: { effort },
      store: false,
      text: request.jsonSchema && {
        format: {
          type: "json_schema",
          name: request.jsonSchema.name,
          schema: request.jsonSchema.schema,
          strict: true,
        },
      },
    });

    if (response.status !== "completed") {
      const reason = response.incomplete_details?.reason ?? response.error?.message ?? "unknown";
      return providerError(`OpenAI response ${response.status ?? "unfinished"}: ${reason}`);
    }

    const refusal = response.output
      .flatMap((item) => (item.type === "message" ? item.content : []))
      .find((part) => part.type === "refusal");
    if (refusal) return providerError(`OpenAI refused: ${refusal.refusal}`);

    if (!response.output_text) return providerError("OpenAI returned no text.");
    return { ok: true, value: { text: response.output_text } };
  } catch (error) {
    return providerError(describeOpenAIError(error));
  }
}

async function embed(texts: readonly string[]): Promise<AdapterResult<number[][]>> {
  const apiKey = readEnv(API_KEY_ENV);
  if (!apiKey) return keyNotSet(API_KEY_ENV);
  if (texts.length === 0) return { ok: true, value: [] };

  try {
    const response = await createClient(apiKey).embeddings.create({
      model: readEnv("OPENAI_EMBEDDINGS_MODEL") ?? "text-embedding-3-small",
      input: [...texts],
      dimensions: EMBEDDING_DIMENSIONS,
    });

    const vectors = [...response.data].sort((a, b) => a.index - b.index).map((item) => item.embedding);
    if (vectors.length !== texts.length) {
      return providerError(`OpenAI returned ${vectors.length} embeddings for ${texts.length} inputs.`);
    }
    const wrongLength = vectors.find((vector) => vector.length !== EMBEDDING_DIMENSIONS);
    if (wrongLength) {
      return providerError(
        `OpenAI returned a ${wrongLength.length}-dimension embedding; expected ${EMBEDDING_DIMENSIONS}.`,
      );
    }
    return { ok: true, value: vectors };
  } catch (error) {
    return providerError(describeOpenAIError(error));
  }
}

function isReasoningEffort(value: string): value is SupportedReasoningEffort {
  return (REASONING_EFFORTS as readonly string[]).includes(value);
}

/** OpenAI's 401 message echoes a masked fragment of the key, so it is replaced. */
function describeOpenAIError(error: unknown): string {
  if (error instanceof OpenAI.AuthenticationError || error instanceof OpenAI.PermissionDeniedError) {
    return `OpenAI rejected ${API_KEY_ENV} (HTTP ${error.status}).`;
  }
  return `OpenAI request failed: ${describeError(error)}`;
}
