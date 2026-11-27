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

export const MAX_ANSWER_REFERENCES = 2;
export const INSIGHT_BUCKET_MINUTES = 5;
