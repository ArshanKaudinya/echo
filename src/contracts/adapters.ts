import type { SpeechHintLanguage, StorageKind } from "./enums";

export type AdapterFailure =
  | { ok: false; reason: "key_not_set"; missing: readonly string[] }
  | { ok: false; reason: "provider_error"; message: string };

export type AdapterResult<T> = { ok: true; value: T } | AdapterFailure;

export interface AudioInput {
  bytes: Uint8Array;
  contentType: string;
}

export interface TranscribeOptions {
  /** Languages Deepgram listens for alongside English; Sarvam detects the language itself. */
  languageHints?: readonly SpeechHintLanguage[];
  /** Domain terms to boost, e.g. the class glossary. */
  keyTerms?: readonly string[];
}

/** A word with its time in the audio; transcript lines take their start and end from these. */
export interface TranscriptWord {
  text: string;
  startMs: number;
  endMs: number;
}

export interface Transcript {
  text: string;
  words: readonly TranscriptWord[];
}

export interface SpeechToText {
  isConfigured(): boolean;
  transcribe(audio: AudioInput, options?: TranscribeOptions): Promise<AdapterResult<Transcript>>;
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface CompletionRequest {
  instructions: string;
  messages: readonly ChatMessage[];
  /** Caps the reply, including any thinking the model does. */
  maxOutputTokens: number;
  /** When set, the model must return JSON matching this JSON Schema; the caller validates it. */
  jsonSchema?: Record<string, unknown>;
}

export interface Completion {
  text: string;
}

export interface LanguageModel {
  isConfigured(): boolean;
  complete(request: CompletionRequest): Promise<AdapterResult<Completion>>;
}

/** A query is a student's question; a document is lecture text that questions are matched against. */
export type EmbeddingPurpose = "query" | "document";

export interface Embeddings {
  isConfigured(): boolean;
  /** Every vector has exactly EMBEDDING_DIMENSIONS entries, in the order of `texts`. */
  embed(texts: readonly string[], purpose: EmbeddingPurpose): Promise<AdapterResult<number[][]>>;
}

export interface ByteRange {
  start: number;
  /** Inclusive; omitted means to the end of the object. */
  end?: number;
}

export interface StoredAudio {
  body: ReadableStream<Uint8Array>;
  contentType: string;
  /** Total size of the object in bytes, regardless of range. */
  size: number;
  /** The inclusive byte range actually returned, when a range was requested. */
  range: Required<ByteRange> | null;
}

export interface AudioStorage {
  readonly kind: StorageKind;
  save(key: string, bytes: Uint8Array, contentType: string): Promise<void>;
  /** Resolves null when the key does not exist. */
  read(key: string, range?: ByteRange): Promise<StoredAudio | null>;
  delete(key: string): Promise<void>;
}

export interface ActiveStorage {
  kind: StorageKind;
  /** Set when the configuration is incomplete or the active storage will not keep audio. */
  warning: string | null;
}
