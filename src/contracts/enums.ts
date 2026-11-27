export const ROLES = ["teacher", "student"] as const;
export type Role = (typeof ROLES)[number];

export const LECTURE_STATUSES = ["recording", "draft", "published"] as const;
export type LectureStatus = (typeof LECTURE_STATUSES)[number];

export const FAQ_STATUSES = ["draft", "approved"] as const;
export type FaqStatus = (typeof FAQ_STATUSES)[number];

/** Languages Deepgram Nova-3 can code-switch with English (`language=multi`). */
export const HOME_LANGUAGES = ["hi", "bn", "ta", "mr", "te", "kn", "gu"] as const;
export type HomeLanguage = (typeof HOME_LANGUAGES)[number];

export const HOME_LANGUAGE_NAMES: Record<HomeLanguage, string> = {
  hi: "Hindi",
  bn: "Bengali",
  ta: "Tamil",
  mr: "Marathi",
  te: "Telugu",
  kn: "Kannada",
  gu: "Gujarati",
};

export const FOLLOW_UP_KINDS = ["simpler", "example", "deeper"] as const;
export type FollowUpKind = (typeof FOLLOW_UP_KINDS)[number];

export const STORAGE_KINDS = ["local", "s3", "vercel_blob"] as const;
export type StorageKind = (typeof STORAGE_KINDS)[number];

export const CLASS_CODE_LENGTH = 6;
export const CLASS_CODE_PATTERN = /^[A-Z0-9]{6}$/;

/** Fixed by the `segments.embedding` column; changing it requires a migration. */
export const EMBEDDING_DIMENSIONS = 1536;

export const TRANSCRIPTION_OUTCOMES = ["transcribed", "key_not_set", "failed"] as const;
export type TranscriptionOutcome = (typeof TRANSCRIPTION_OUTCOMES)[number];

/** The recorder stops and restarts on this interval so every chunk is a complete, playable file. */
export const RECORDING_CHUNK_MS = 30_000;

/** Segments retrieved across a class's published lectures for each question. */
export const RETRIEVAL_TOP_K = 3;
export const MAX_ANSWER_REFERENCES = 2;
export const MAX_ANSWER_WORDS = 60;

/** Heard text shorter than this is treated as not heard; after this many misses the student gets a text box. */
export const MIN_HEARD_WORDS = 3;
export const HEARING_FAILURES_BEFORE_TEXT_INPUT = 2;

export const INSIGHT_BUCKET_MINUTES = 5;
