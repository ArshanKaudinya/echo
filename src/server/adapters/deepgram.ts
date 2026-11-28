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
import { readEnv } from "@/server/env";
import { describeError, keyNotSet, providerError } from "./failures";

const API_KEY_ENV = "DEEPGRAM_API_KEY";
const LISTEN_URL = "https://api.deepgram.com/v1/listen";
/** Short enough that a slow transcription is saved as failed within the 60 s function limit. */
const REQUEST_TIMEOUT_MS = 40_000;

const deepgramWordSchema = z.object({
  word: z.string(),
  punctuated_word: z.string().optional(),
  start: z.number(),
  end: z.number(),
  confidence: z.number(),
  language: z.string().optional(),
});

const deepgramResponseSchema = z.object({
  results: z.object({
    channels: z.array(
      z.object({
        alternatives: z.array(
          z.object({
            transcript: z.string(),
            words: z.array(deepgramWordSchema),
            languages: z.array(z.string()).optional(),
          }),
        ),
      }),
    ),
  }),
});

const deepgramErrorSchema = z.object({ err_msg: z.string() });

export const deepgramSpeechToText: SpeechToText = {
  isConfigured: () => readEnv(API_KEY_ENV) !== undefined,
  transcribe,
};

async function transcribe(
  audio: AudioInput,
  options: TranscribeOptions = {},
): Promise<AdapterResult<Transcript>> {
  const apiKey = readEnv(API_KEY_ENV);
  if (!apiKey) return keyNotSet(API_KEY_ENV);

  let response = await requestTranscript(apiKey, audio, options);
  if (response instanceof Response && response.status === 400 && hasListeningOptions(options)) {
    console.warn(
      `[deepgram] rejected the language hints or key terms; retrying without them. ${await describeHttpFailure(response)}`,
    );
    response = await requestTranscript(apiKey, audio, {});
  }
  if (!(response instanceof Response)) return response;
  if (!response.ok) return providerError(await describeHttpFailure(response));

  const parsed = deepgramResponseSchema.safeParse(await response.json().catch(() => null));
  if (!parsed.success) return providerError("Deepgram returned an unexpected response shape.");

  const alternative = parsed.data.results.channels[0]?.alternatives[0];
  if (!alternative) return providerError("Deepgram returned no transcript alternatives.");

  const words = alternative.words.map(
    (word): TranscriptWord => ({
      text: word.punctuated_word ?? word.word,
      startMs: Math.round(word.start * 1000),
      endMs: Math.round(word.end * 1000),
      confidence: word.confidence,
      language: word.language ?? null,
    }),
  );

  return {
    ok: true,
    value: {
      text: alternative.transcript,
      words,
      detectedLanguages: alternative.languages ?? languagesByWordCount(words),
    },
  };
}

async function requestTranscript(
  apiKey: string,
  audio: AudioInput,
  options: TranscribeOptions,
): Promise<Response | AdapterFailure> {
  try {
    return await fetch(listenUrl(options), {
      method: "POST",
      headers: { Authorization: `Token ${apiKey}`, "Content-Type": audio.contentType },
      // Copying narrows a possibly SharedArrayBuffer-backed view to one fetch accepts.
      body: new Uint8Array(audio.bytes),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    return providerError(`Deepgram request failed: ${describeError(error)}`);
  }
}

/** Deepgram answers 400 to a language hint or key term it doesn't support. */
function hasListeningOptions(options: TranscribeOptions): boolean {
  return Boolean(options.languageHints?.length || options.keyTerms?.length);
}

function listenUrl(options: TranscribeOptions): URL {
  const url = new URL(LISTEN_URL);
  url.searchParams.set("model", readEnv("DEEPGRAM_MODEL") ?? "nova-3");
  url.searchParams.set("language", readEnv("DEEPGRAM_LANGUAGE") ?? "multi");
  url.searchParams.set("smart_format", "true");
  if (options.languageHints?.length) {
    for (const hint of ["en", ...options.languageHints]) url.searchParams.append("language_hint", hint);
  }
  for (const term of options.keyTerms ?? []) url.searchParams.append("keyterm", term);
  return url;
}

async function describeHttpFailure(response: Response): Promise<string> {
  if (response.status === 401 || response.status === 403) {
    return `Deepgram rejected ${API_KEY_ENV} (HTTP ${response.status}).`;
  }
  const body = deepgramErrorSchema.safeParse(await response.json().catch(() => null));
  const detail = body.success ? body.data.err_msg : response.statusText;
  return `Deepgram HTTP ${response.status}: ${detail}`;
}

/** Deepgram omits `languages` on some code-switched audio; derive it the same way it would. */
function languagesByWordCount(words: readonly TranscriptWord[]): string[] {
  const counts = new Map<string, number>();
  for (const { language } of words) {
    if (language) counts.set(language, (counts.get(language) ?? 0) + 1);
  }
  return [...counts.entries()].sort(([, a], [, b]) => b - a).map(([language]) => language);
}
