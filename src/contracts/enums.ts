export const ROLES = ["teacher", "student"] as const;
export type Role = (typeof ROLES)[number];

export const LECTURE_STATUSES = ["recording", "draft", "published"] as const;
export type LectureStatus = (typeof LECTURE_STATUSES)[number];

/** Languages passed to Deepgram Nova-3 as speech-to-text hints beside English; only Hindi follows from an answer language. */
export const SPEECH_HINT_LANGUAGES = ["hi"] as const;
export type SpeechHintLanguage = (typeof SPEECH_HINT_LANGUAGES)[number];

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

/** Segments retrieved from the lecture for each question. */
export const RETRIEVAL_TOP_K = 3;

/** While recording, a level this long below speech shows "Move the phone closer". */
export const QUIET_RECORDING_WARNING_MS = 10_000;

export const SESSION_SECRET_STATUSES = ["configured", "ephemeral"] as const;
export type SessionSecretStatus = (typeof SESSION_SECRET_STATUSES)[number];

/** Where a student's own question stands; "taken up in class" comes from its doubt's `cleared_at`. */
export const QUESTION_STATUSES = ["answered", "resolved", "unclear"] as const;
export type QuestionStatus = (typeof QUESTION_STATUSES)[number];

export const APP_LANGUAGES = ["en", "hi"] as const;
export type AppLanguage = (typeof APP_LANGUAGES)[number];

export const ANSWER_LANGUAGES = ["en", "hinglish", "hi"] as const;
export type AnswerLanguage = (typeof ANSWER_LANGUAGES)[number];

export const PRACTICE_SELF_ASSESSMENTS = ["got_it", "partly", "not_yet"] as const;
export type PracticeSelfAssessment = (typeof PRACTICE_SELF_ASSESSMENTS)[number];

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
