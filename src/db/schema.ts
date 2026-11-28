import { sql } from "drizzle-orm";
import {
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
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import {
  ANSWER_LANGUAGES,
  APP_LANGUAGES,
  CLASS_CODE_LENGTH,
  EMBEDDING_DIMENSIONS,
  FAQ_STATUSES,
  FOLLOW_UP_KINDS,
  HOME_LANGUAGES,
  LECTURE_STATUSES,
  QUESTION_STATUSES,
  ROLES,
  TEXT_SIZES,
  TRANSCRIPTION_OUTCOMES,
} from "@/contracts/enums";

export const roleEnum = pgEnum("role", ROLES);
export const lectureStatusEnum = pgEnum("lecture_status", LECTURE_STATUSES);
export const faqStatusEnum = pgEnum("faq_status", FAQ_STATUSES);
export const homeLanguageEnum = pgEnum("home_language", HOME_LANGUAGES);
export const transcriptionOutcomeEnum = pgEnum("transcription_outcome", TRANSCRIPTION_OUTCOMES);
export const followUpKindEnum = pgEnum("follow_up_kind", FOLLOW_UP_KINDS);
export const questionStatusEnum = pgEnum("question_status", QUESTION_STATUSES);
export const appLanguageEnum = pgEnum("app_language", APP_LANGUAGES);
export const answerLanguageEnum = pgEnum("answer_language", ANSWER_LANGUAGES);
export const textSizeEnum = pgEnum("text_size", TEXT_SIZES);

const id = () => uuid("id").primaryKey().defaultRandom();
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const users = pgTable("users", {
  id: id(),
  name: text("name").notNull(),
  role: roleEnum("role").notNull(),
  homeLanguage: homeLanguageEnum("home_language"),
  appLanguage: appLanguageEnum("app_language").notNull().default("en"),
  answerLanguage: answerLanguageEnum("answer_language").notNull().default("en"),
  textSize: textSizeEnum("text_size").notNull().default("M"),
  createdAt: createdAt(),
});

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
    createdAt: createdAt(),
  },
  (t) => [index("lectures_class_status_idx").on(t.classId, t.status)],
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
    positionMs: integer("position_ms").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.lectureId] }),
    index("lecture_progress_lecture_idx").on(t.lectureId),
    check("lecture_progress_position", sql`${t.positionMs} >= 0`),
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
    status: questionStatusEnum("status").notNull().default("answered"),
    parentQuestionId: uuid("parent_question_id").references((): AnyPgColumn => questions.id, {
      onDelete: "cascade",
    }),
    followUpKind: followUpKindEnum("follow_up_kind"),
    heardText: text("heard_text").notNull(),
    finalText: text("final_text").notNull(),
    /** Set on root questions only; follow-ups reuse their root's. */
    embedding: vector("embedding", { dimensions: EMBEDDING_DIMENSIONS }),
    answer: text("answer"),
    notCovered: boolean("not_covered").notNull().default(false),
    teacherAnswer: text("teacher_answer"),
    teacherCorrectedAt: timestamp("teacher_corrected_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    index("questions_class_created_idx").on(t.classId, t.createdAt),
    index("questions_lecture_idx").on(t.lectureId),
    index("questions_student_created_idx").on(t.studentId, t.createdAt),
    index("questions_parent_idx").on(t.parentQuestionId),
    index("questions_class_teacher_answer_idx").on(t.classId).where(sql`${t.teacherAnswer} is not null`),
    check(
      "questions_teacher_correction_pair",
      sql`(${t.teacherAnswer} is null) = (${t.teacherCorrectedAt} is null)`,
    ),
    check(
      "questions_follow_up_has_parent",
      sql`${t.followUpKind} is null or ${t.parentQuestionId} is not null`,
    ),
  ],
);

export const questionSegments = pgTable(
  "question_segments",
  {
    questionId: uuid("question_id")
      .notNull()
      .references(() => questions.id, { onDelete: "cascade" }),
    segmentId: uuid("segment_id")
      .notNull()
      .references(() => segments.id, { onDelete: "cascade" }),
    rank: integer("rank").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.questionId, t.segmentId] }),
    index("question_segments_segment_idx").on(t.segmentId),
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
    citedLineId: uuid("cited_line_id").references(() => transcriptLines.id, { onDelete: "set null" }),
    /** Set when the teacher ticks the doubt off as taken up in class. */
    clearedAt: timestamp("cleared_at", { withTimezone: true }),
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

export const faqs = pgTable(
  "faqs",
  {
    id: id(),
    lectureId: uuid("lecture_id")
      .notNull()
      .references(() => lectures.id, { onDelete: "cascade" }),
    question: text("question").notNull(),
    answer: text("answer").notNull(),
    status: faqStatusEnum("status").notNull().default("draft"),
    askedCount: integer("asked_count").notNull().default(0),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("faqs_lecture_status_idx").on(t.lectureId, t.status)],
);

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
