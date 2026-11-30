import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  bigint,
  boolean,
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
  vector,
} from "drizzle-orm/pg-core";
import {
  ABSTAIN_REASONS,
  ANSWER_LANGUAGES,
  APP_LANGUAGES,
  CLASS_CODE_LENGTH,
  EMBEDDING_DIMENSIONS,
  LECTURE_STATUSES,
  PRACTICE_SELF_ASSESSMENTS,
  QUESTION_STATUSES,
  ROLES,
  TEXT_SIZES,
  TRANSCRIPTION_OUTCOMES,
} from "@/contracts/enums";

export const roleEnum = pgEnum("role", ROLES);
export const lectureStatusEnum = pgEnum("lecture_status", LECTURE_STATUSES);
export const transcriptionOutcomeEnum = pgEnum("transcription_outcome", TRANSCRIPTION_OUTCOMES);
export const questionStatusEnum = pgEnum("question_status", QUESTION_STATUSES);
export const appLanguageEnum = pgEnum("app_language", APP_LANGUAGES);
export const answerLanguageEnum = pgEnum("answer_language", ANSWER_LANGUAGES);
export const textSizeEnum = pgEnum("text_size", TEXT_SIZES);
export const practiceSelfAssessmentEnum = pgEnum("practice_self_assessment", PRACTICE_SELF_ASSESSMENTS);
export const abstainReasonEnum = pgEnum("abstain_reason", ABSTAIN_REASONS);

const id = () => uuid("id").primaryKey().defaultRandom();
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

const updatedAt = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();

/**
 * Accounts, also Better Auth's user model. `email` is null only for guest accounts made before sign-in had passwords.
 */
export const users = pgTable(
  "users",
  {
    id: id(),
    name: text("name").notNull(),
    email: text("email"),
    emailVerified: boolean("email_verified").notNull().default(false),
    image: text("image"),
    role: roleEnum("role").notNull(),
    appLanguage: appLanguageEnum("app_language").notNull().default("en"),
    answerLanguage: answerLanguageEnum("answer_language").notNull().default("en"),
    textSize: textSizeEnum("text_size").notNull().default("M"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("users_email_unique").on(t.email)],
);

/** Better Auth's session model: one row per signed-in browser. */
export const authSessions = pgTable(
  "auth_sessions",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    token: text("token").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("auth_sessions_token_unique").on(t.token), index("auth_sessions_user_idx").on(t.userId)],
);

/** Better Auth's account model: how someone signs in; Echo has only email and password (`credential`). */
export const authAccounts = pgTable(
  "auth_accounts",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    providerId: text("provider_id").notNull(),
    accountId: text("account_id").notNull(),
    password: text("password"),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("auth_accounts_provider_account_unique").on(t.providerId, t.accountId),
    index("auth_accounts_user_idx").on(t.userId),
  ],
);

/** Better Auth's short-lived values, such as OAuth state. */
export const authVerifications = pgTable(
  "auth_verifications",
  {
    id: id(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("auth_verifications_identifier_idx").on(t.identifier)],
);

/** Better Auth's rate-limit counters, kept in the database so every serverless instance shares them. */
export const authRateLimits = pgTable(
  "auth_rate_limits",
  {
    id: id(),
    key: text("key").notNull(),
    count: integer("count").notNull(),
    lastRequest: bigint("last_request", { mode: "number" }).notNull(),
  },
  (t) => [uniqueIndex("auth_rate_limits_key_unique").on(t.key)],
);

export const classes = pgTable(
  "classes",
  {
    id: id(),
    name: text("name").notNull(),
    subject: text("subject"),
    code: varchar("code", { length: CLASS_CODE_LENGTH }).notNull(),
    teacherId: uuid("teacher_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("classes_code_unique").on(t.code),
    index("classes_teacher_idx").on(t.teacherId),
    check("classes_code_format", sql`${t.code} ~ '^[A-Z0-9]{6}$'`),
  ],
);

export const memberships = pgTable(
  "memberships",
  {
    classId: uuid("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.classId, t.userId] }), index("memberships_user_idx").on(t.userId)],
);

export const lectures = pgTable(
  "lectures",
  {
    id: id(),
    classId: uuid("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "cascade" }),
    topic: text("topic").notNull(),
    status: lectureStatusEnum("status").notNull().default("recording"),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    glossaryBuiltAt: timestamp("glossary_built_at", { withTimezone: true }),
    /** Parts the recorder made, reported when the class ended; null while recording and for older lectures. */
    recordedParts: integer("recorded_parts"),
    createdAt: createdAt(),
  },
  (t) => [
    index("lectures_class_status_idx").on(t.classId, t.status),
    check("lectures_recorded_parts", sql`${t.recordedParts} >= 0`),
  ],
);

export const segments = pgTable(
  "segments",
  {
    id: id(),
    lectureId: uuid("lecture_id")
      .notNull()
      .references(() => lectures.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    startMs: integer("start_ms").notNull(),
    endMs: integer("end_ms").notNull(),
    text: text("text").notNull(),
    transcription: transcriptionOutcomeEnum("transcription").notNull(),
    audioPath: text("audio_path").notNull(),
    embedding: vector("embedding", { dimensions: EMBEDDING_DIMENSIONS }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("segments_lecture_position_unique").on(t.lectureId, t.position),
    index("segments_embedding_hnsw_idx").using("hnsw", t.embedding.op("vector_cosine_ops")),
    check("segments_time_range", sql`${t.startMs} >= 0 AND ${t.endMs} >= ${t.startMs}`),
  ],
);

/** Sentence-sized lines of a segment's transcript; times are from the start of the lecture. */
export const transcriptLines = pgTable(
  "transcript_lines",
  {
    id: id(),
    lectureId: uuid("lecture_id")
      .notNull()
      .references(() => lectures.id, { onDelete: "cascade" }),
    segmentId: uuid("segment_id")
      .notNull()
      .references(() => segments.id, { onDelete: "cascade" }),
    startMs: integer("start_ms").notNull(),
    endMs: integer("end_ms").notNull(),
    text: text("text").notNull(),
  },
  (t) => [
    index("transcript_lines_lecture_start_idx").on(t.lectureId, t.startMs),
    index("transcript_lines_segment_idx").on(t.segmentId),
    check("transcript_lines_time_range", sql`${t.startMs} >= 0 AND ${t.endMs} >= ${t.startMs}`),
  ],
);

/** A row means the student has opened the lecture. */
export const lectureProgress = pgTable(
  "lecture_progress",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    lectureId: uuid("lecture_id")
      .notNull()
      .references(() => lectures.id, { onDelete: "cascade" }),
    /** Where playback resumes */
    positionMs: integer("position_ms").notNull().default(0),
    /** Audio actually played, capped at the lecture's length; seeking adds nothing */
    listenedMs: integer("listened_ms").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.lectureId] }),
    index("lecture_progress_lecture_idx").on(t.lectureId),
    check("lecture_progress_position", sql`${t.positionMs} >= 0`),
    check("lecture_progress_listened", sql`${t.listenedMs} >= 0`),
  ],
);

export const questions = pgTable(
  "questions",
  {
    id: id(),
    classId: uuid("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "cascade" }),
    studentId: uuid("student_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Null only for questions asked before questions were tied to a lecture. */
    lectureId: uuid("lecture_id").references(() => lectures.id, { onDelete: "cascade" }),
    contextLineId: uuid("context_line_id").references(() => transcriptLines.id, { onDelete: "set null" }),
    citedLineId: uuid("cited_line_id").references(() => transcriptLines.id, { onDelete: "set null" }),
    /** Why `answer` is a fixed message instead of model text; null when the answer cites a line. */
    abstainReason: abstainReasonEnum("abstain_reason"),
    /** "Explain it more simply": the student's own earlier question this one follows up. */
    parentQuestionId: uuid("parent_question_id").references((): AnyPgColumn => questions.id, { onDelete: "set null" }),
    status: questionStatusEnum("status").notNull().default("answered"),
    /** Chosen by the client per submission, so a retried request returns the question it already created. */
    requestId: uuid("request_id"),
    heardText: text("heard_text").notNull(),
    finalText: text("final_text").notNull(),
    answer: text("answer"),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("questions_student_request_unique").on(t.studentId, t.requestId),
    index("questions_class_created_idx").on(t.classId, t.createdAt),
    index("questions_lecture_idx").on(t.lectureId),
    index("questions_student_created_idx").on(t.studentId, t.createdAt),
  ],
);

export const doubts = pgTable(
  "doubts",
  {
    id: id(),
    classId: uuid("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "cascade" }),
    lectureId: uuid("lecture_id")
      .notNull()
      .references(() => lectures.id, { onDelete: "cascade" }),
    questionId: uuid("question_id").references(() => questions.id, { onDelete: "set null" }),
    contextLineId: uuid("context_line_id").references(() => transcriptLines.id, { onDelete: "set null" }),
    citedLineId: uuid("cited_line_id").references(() => transcriptLines.id, { onDelete: "set null" }),
    /** Set when the teacher ticks the doubt off as taken up in class. */
    clearedAt: timestamp("cleared_at", { withTimezone: true }),
    /** The teacher's written reply, which every student who sees the doubt sees. */
    teacherReply: text("teacher_reply"),
    teacherRepliedAt: timestamp("teacher_replied_at", { withTimezone: true }),
    authorId: uuid("author_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    text: text("text").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index("doubts_class_idx").on(t.classId),
    index("doubts_lecture_idx").on(t.lectureId),
    uniqueIndex("doubts_question_unique").on(t.questionId),
    check(
      "doubts_teacher_reply_dated",
      sql`(${t.teacherReply} IS NULL) = (${t.teacherRepliedAt} IS NULL)`,
    ),
  ],
);

export const doubtVotes = pgTable(
  "doubt_votes",
  {
    doubtId: uuid("doubt_id")
      .notNull()
      .references(() => doubts.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.doubtId, t.userId] })],
);

/**
 * The teacher's one "try a new example" question for a lecture, with the answer students see after they try.
 * `revision` goes up when the teacher replaces the question; fixing its wording keeps it.
 */
export const practiceQuestions = pgTable(
  "practice_questions",
  {
    lectureId: uuid("lecture_id")
      .primaryKey()
      .references(() => lectures.id, { onDelete: "cascade" }),
    revision: integer("revision").notNull().default(1),
    question: text("question").notNull(),
    answer: text("answer").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [check("practice_questions_revision", sql`${t.revision} >= 1`)],
);

/** A student's latest try at one revision of a lecture's practice question; tries at earlier revisions are kept. */
export const practiceAttempts = pgTable(
  "practice_attempts",
  {
    id: id(),
    lectureId: uuid("lecture_id")
      .notNull()
      .references(() => lectures.id, { onDelete: "cascade" }),
    studentId: uuid("student_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    revision: integer("revision").notNull(),
    response: text("response").notNull(),
    selfAssessment: practiceSelfAssessmentEnum("self_assessment"),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("practice_attempts_lecture_student_revision_unique").on(t.lectureId, t.studentId, t.revision),
  ],
);

/** Moments the teacher marked in a lecture; titled ones are its "Start here". */
export const keyMoments = pgTable(
  "key_moments",
  {
    id: id(),
    lectureId: uuid("lecture_id")
      .notNull()
      .references(() => lectures.id, { onDelete: "cascade" }),
    atMs: integer("at_ms").notNull(),
    title: text("title"),
    createdAt: createdAt(),
  },
  (t) => [index("key_moments_lecture_idx").on(t.lectureId, t.atMs), check("key_moments_at", sql`${t.atMs} >= 0`)],
);

/**
 * Stored audio whose database rows are gone. Paths are queued in the transaction that deletes the rows, then deleted
 * from storage afterwards; nothing can play a queued path because audio is served only for live segments.
 */
export const storageDeletions = pgTable("storage_deletions", {
  path: text("path").primaryKey(),
  attempts: integer("attempts").notNull().default(0),
  createdAt: createdAt(),
});

export const glossaryTerms = pgTable(
  "glossary_terms",
  {
    id: id(),
    classId: uuid("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "cascade" }),
    lectureId: uuid("lecture_id")
      .notNull()
      .references(() => lectures.id, { onDelete: "cascade" }),
    term: text("term").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("glossary_terms_class_lower_term_unique").on(t.classId, sql`lower(${t.term})`),
    index("glossary_terms_lecture_idx").on(t.lectureId),
  ],
);

export const rateLimits = pgTable(
  "rate_limits",
  {
    key: text("key").notNull(),
    windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
    count: integer("count").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.key, t.windowStart] })],
);
