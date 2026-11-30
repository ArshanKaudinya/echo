import "server-only";
import { z } from "zod";
import type {
  AdapterFailure,
  AdapterResult,
  AudioInput,
  SpeechToText,
  TranscribeOptions,
  Transcript,
  TranscriptWord,
} from "@/contracts/adapters";
import type { Deadline } from "@/server/deadline";
import { readEnv } from "@/server/env";
import { describeError, keyNotSet, providerError } from "./failures";

const API_KEY_ENV = "SARVAM_API_KEY";
const SPEECH_TO_TEXT_URL = "https://api.sarvam.ai/speech-to-text";
const REQUEST_TIMEOUT_MS = 40_000;
/** Sarvam's limits for `keyterms`. */
const MAX_KEY_TERMS = 50;
const MAX_KEY_TERM_CHARS = 64;

const sarvamWordSchema = z.object({
  text: z.string(),
  start: z.number().nullable(),
  end: z.number().nullable(),
});

const sarvamResponseSchema = z.object({
  transcript: z.string(),
  words: z.array(sarvamWordSchema).nullable().optional(),
});

const sarvamErrorSchema = z.union([
  z.object({ error: z.object({ message: z.string() }) }).transform(({ error }) => error.message),
  z.object({ detail: z.string() }).transform(({ detail }) => detail),
]);

/**
 * Sarvam Saaras (speech-to-text for Indian languages). `codemix` mode writes Hindi in Devanagari and English words,
 * like the science terms teachers use, in English. The language is detected per request. Requests take at most 30 s
 * of audio, which is why recordings are cut into RECORDING_CHUNK_MS parts.
 */
export function createSarvamSpeechToText(deadline: Deadline): SpeechToText {
  return {
    isConfigured: () => readEnv(API_KEY_ENV) !== undefined,
    transcribe: (audio, options) => transcribe(audio, options ?? {}, deadline),
  };
}

async function transcribe(
  audio: AudioInput,
  options: TranscribeOptions,
  deadline: Deadline,
): Promise<AdapterResult<Transcript>> {
  const apiKey = readEnv(API_KEY_ENV);
  if (!apiKey) return keyNotSet(API_KEY_ENV);

  let response: Response;
  try {
    response = await fetch(SPEECH_TO_TEXT_URL, {
      method: "POST",
      headers: { "api-subscription-key": apiKey },
      body: requestForm(audio, options),
      signal: deadline.signal(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    return providerError(`Sarvam request failed: ${describeError(error)}`);
  }
  if (!response.ok) return describeHttpFailure(response);

  const parsed = sarvamResponseSchema.safeParse(await response.json().catch(() => null));
  if (!parsed.success) return providerError("Sarvam returned an unexpected response shape.");

  return {
    ok: true,
    value: {
      text: parsed.data.transcript.trim(),
      words: timedWords(parsed.data.words ?? []),
    },
  };
}

function requestForm(audio: AudioInput, options: TranscribeOptions): FormData {
  const form = new FormData();
  // Copying narrows a possibly SharedArrayBuffer-backed view to one Blob accepts.
  form.set(
    "file",
    new Blob([new Uint8Array(audio.bytes)], { type: audio.contentType }),
    fileNameFor(audio.contentType),
  );
  form.set("model", readEnv("SARVAM_STT_MODEL") ?? "saaras:v4");
  form.set("mode", readEnv("SARVAM_STT_MODE") ?? "codemix");
  form.set("language_code", "unknown");
  form.set("timestamp_granularity", "word");
  const keyTerms = sarvamKeyTerms(options.keyTerms ?? []);
  if (keyTerms.length > 0) form.set("keyterms", JSON.stringify(keyTerms));
  return form;
}

/** The glossary terms Sarvam accepts: at most 50, each at most 64 characters, in the order given. */
export function sarvamKeyTerms(terms: readonly string[]): string[] {
  return terms
    .map((term) => term.trim())
    .filter((term) => term !== "" && term.length <= MAX_KEY_TERM_CHARS)
    .slice(0, MAX_KEY_TERMS);
}

/** Sarvam may leave a word's start or end out; it takes its neighbour's, so every line still gets a time. */
export function timedWords(words: readonly z.infer<typeof sarvamWordSchema>[]): TranscriptWord[] {
  let previousEndMs = 0;
  return words.map((word) => {
    const startMs = word.start === null ? previousEndMs : Math.round(word.start * 1000);
    const endMs = Math.max(startMs, word.end === null ? startMs : Math.round(word.end * 1000));
    previousEndMs = endMs;
    return { text: word.text, startMs, endMs };
  });
}

function fileNameFor(contentType: string): string {
  const type = contentType.split(";")[0]?.trim().toLowerCase();
  const extension =
    {
      "audio/webm": "webm",
      "audio/ogg": "ogg",
      "audio/mp4": "m4a",
      "audio/aac": "aac",
      "audio/wav": "wav",
    }[type ?? ""] ?? "audio";
  return `audio.${extension}`;
}

async function describeHttpFailure(response: Response): Promise<AdapterFailure> {
  if (response.status === 401 || response.status === 403) {
    return providerError(`Sarvam rejected ${API_KEY_ENV} (HTTP ${response.status}).`);
  }
  const body = sarvamErrorSchema.safeParse(await response.json().catch(() => null));
  return providerError(`Sarvam HTTP ${response.status}: ${body.success ? body.data : response.statusText}`);
}
