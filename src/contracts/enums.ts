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

export const STORAGE_KIND_NAMES: Record<StorageKind, string> = {
  local: "local disk",
  s3: "S3 storage",
  vercel_blob: "Vercel Blob",
};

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

/** While the mic is held this long without speech, Echo says it is listening. */
export const SILENT_HOLD_PROMPT_MS = 6_000;
/** While recording, a level this long below speech shows "Move the phone closer". */
export const QUIET_RECORDING_WARNING_MS = 10_000;

export const MAX_DRAFT_FAQS = 5;
export const MIN_QUESTIONS_FOR_FAQ_DRAFT = 2;

/** Teacher-corrected answers to similar questions offered to the model alongside the segments. */
export const TEACHER_ANSWERS_TOP_K = 2;

export const SESSION_SECRET_STATUSES = ["configured", "ephemeral"] as const;
export type SessionSecretStatus = (typeof SESSION_SECRET_STATUSES)[number];

/** Where a student's own question stands; "taken up in class" comes from its doubt's `cleared_at`. */
export const QUESTION_STATUSES = ["answered", "resolved", "unclear"] as const;
export type QuestionStatus = (typeof QUESTION_STATUSES)[number];

export const APP_LANGUAGES = ["en", "hi"] as const;
export type AppLanguage = (typeof APP_LANGUAGES)[number];

export const ANSWER_LANGUAGES = ["en", "hinglish", "hi"] as const;
export type AnswerLanguage = (typeof ANSWER_LANGUAGES)[number];

export const TEXT_SIZES = ["S", "M", "L"] as const;
export type TextSize = (typeof TEXT_SIZES)[number];

/** A lecture counts as done once this fraction of it has been played. */
export const DONE_FRACTION = 0.9;
/** Share of a minute's doubts that spills into each neighbouring minute on the "where students got stuck" chart. */
export const STUCK_SPILL = 0.35;
export const STUCK_TOP_MOMENTS = 3;
export const TOAST_MS = 2_800;
/** The answer loader stays up at least this long so an instant answer doesn't flash. */
export const MIN_ANSWER_LOADER_MS = 1_000;
export const PROGRESS_SAVE_MS = 10_000;
/** "Hear it from class" starts this far before the cited line. */
export const HEAR_LEAD_IN_MS = 2_000;
