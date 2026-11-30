import { z } from "zod";
import {
  ABSTAIN_REASONS,
  PRACTICE_SELF_ASSESSMENTS,
  QUESTION_STATUSES,
} from "./enums";
import { Id, IsoDateTime } from "./common";
import { TeacherReply } from "./doubts";
import { AudioChunk, LineAskCount, LineRef, TranscriptLine } from "./lines";
import { StartHereMoment } from "./moments";
import { QuestionText } from "./questions";

/** A published lecture as a student sees it in their list. */
export const StudentLectureSummary = z.object({
  id: Id,
  classId: Id,
  title: z.string(),
  className: z.string(),
  subject: z.string().nullable(),
  teacherName: z.string(),
  publishedAt: IsoDateTime,
  durationMs: z.number().int().nonnegative(),
  /** Null until the student first opens the lecture; that is what "New" means. Where playback resumes. */
  positionMs: z.number().int().nonnegative().nullable(),
  /** How much of the lecture the student has actually played; seeking adds nothing. */
  listenedMs: z.number().int().nonnegative(),
});
export type StudentLectureSummary = z.infer<typeof StudentLectureSummary>;

/** GET (server-rendered) — every published lecture across the classes the student has joined, newest first */

/** What a student sees for their own question; "cleared" means the teacher took its class doubt up in class. */
export const MY_QUESTION_STATUSES = [...QUESTION_STATUSES, "cleared"] as const;
export const MyQuestionStatus = z.enum(MY_QUESTION_STATUSES);
export type MyQuestionStatus = z.infer<typeof MyQuestionStatus>;

export const AbstainReason = z.enum(ABSTAIN_REASONS);
export type AbstainReason = z.infer<typeof AbstainReason>;

/**
 * `citedLine` null means Echo could not support an answer from the lecture: `answer` is then a fixed message chosen by
 * `abstainReason`, never model text, and nothing may be presented as the teacher's support for it.
 * Private to its author: no other student ever receives `answer`.
 */
export const MyQuestion = z.object({
  id: Id,
  lectureId: Id,
  /** The student's own earlier question this one asks to explain more simply; the thread shows them together. */
  followUpOf: Id.nullable(),
  text: z.string(),
  contextLine: LineRef.nullable(),
  citedLine: LineRef.nullable(),
  answer: z.string(),
  /** Set exactly when `citedLine` is null */
  abstainReason: AbstainReason.nullable(),
  status: MyQuestionStatus,
  /** The student chose to add it to the lecture's class doubts, without their name. */
  sharedWithClass: z.boolean(),
  /** The teacher's reply to the class doubt this question was shared as */
  teacherReply: TeacherReply.nullable(),
  createdAt: IsoDateTime,
});
export type MyQuestion = z.infer<typeof MyQuestion>;

/**
 * A doubt a student shared with the class, as classmates see it: the shared wording, the line Echo verified and the
 * teacher's reply. Never the author's private answer, and never who: only whether the viewer posted it.
 */
export const ClassDoubt = z.object({
  id: Id,
  text: z.string(),
  citedLine: LineRef.nullable(),
  teacherReply: TeacherReply.nullable(),
  voteCount: z.number().int().nonnegative(),
  votedByMe: z.boolean(),
  postedByMe: z.boolean(),
  cleared: z.boolean(),
  createdAt: IsoDateTime,
});
export type ClassDoubt = z.infer<typeof ClassDoubt>;

export const PracticeSelfAssessment = z.enum(PRACTICE_SELF_ASSESSMENTS);
export type PracticeSelfAssessment = z.infer<typeof PracticeSelfAssessment>;

export const PracticeAttempt = z.object({
  response: z.string(),
  selfAssessment: PracticeSelfAssessment.nullable(),
});
export type PracticeAttempt = z.infer<typeof PracticeAttempt>;

/**
 * The lecture's "try a new example" question. The teacher's answer is only present once the student has tried this
 * revision; a try at an earlier revision is not shown.
 */
export const StudentPractice = z.object({
  revision: z.number().int().positive(),
  question: z.string(),
  myAttempt: PracticeAttempt.nullable(),
  answer: z.string().nullable(),
});
export type StudentPractice = z.infer<typeof StudentPractice>;

export const PracticeResponseText = z.string().trim().min(1).max(2000);

const PracticeRevision = z.number().int().positive();

/**
 * POST /api/lectures/[lectureId]/practice/attempt (student member, published lecture with a practice question).
 * Sending `response` records or replaces the try; sending only `selfAssessment` rates the existing try (no try → 409).
 * `revision` is the one the student saw; once the teacher has set a new question it is stale → 409, and the client
 * reloads.
 */
export const PracticeAttemptRequest = z.union([
  z.object({ revision: PracticeRevision, response: PracticeResponseText }),
  z.object({
    revision: PracticeRevision,
    selfAssessment: PracticeSelfAssessment,
  }),
]);
export type PracticeAttemptRequest = z.infer<typeof PracticeAttemptRequest>;

export const PracticeAttemptResponse = z.object({ practice: StudentPractice });
export type PracticeAttemptResponse = z.infer<typeof PracticeAttemptResponse>;

/** Server-rendered lecture screen for a student */
export const StudentLectureView = z.object({
  lecture: StudentLectureSummary,
  lines: z.array(TranscriptLine),
  /** Keyed by line id; lines nobody asked about are absent. */
  askCounts: z.record(Id, LineAskCount),
  audio: z.array(AudioChunk),
  /** Newest first */
  myQuestions: z.array(MyQuestion),
  /** Most votes first */
  classDoubts: z.array(ClassDoubt),
  practice: StudentPractice.nullable(),
  /** The teacher's titled key moments, in lecture order: the lecture's "Start here" */
  keyMoments: z.array(StartHereMoment),
});
export type StudentLectureView = z.infer<typeof StudentLectureView>;

/**
 * POST /api/lectures/[lectureId]/progress (student) → 204. Also sent with navigator.sendBeacon.
 * `positionMs` is where to resume; `listenedDeltaMs` is playback since the last save, counted only while audio played
 * without a seek; left out (a tab opened before Echo counted it), it is 0. The server caps the total at the lecture's
 * length.
 */
export const SaveProgressRequest = z.object({
  positionMs: z
    .number()
    .int()
    .nonnegative()
    .max(6 * 60 * 60 * 1000),
  listenedDeltaMs: z
    .number()
    .int()
    .nonnegative()
    .max(60 * 60 * 1000)
    .default(0),
});
export type SaveProgressRequest = z.infer<typeof SaveProgressRequest>;

/** POST /api/lectures/[lectureId]/questions (student) — answered from that lecture in the student's answer language */
export const AskAboutLectureRequest = z.object({
  /** New per submission and reused on retry: a repeated id returns the question it already created. */
  requestId: Id,
  heardText: z.string().max(2000),
  text: QuestionText,
  contextLineId: Id.nullable(),
  /** "Explain it more simply": the student's own earlier question on this lecture; keeps its lines as the source. */
  followUpOf: Id.nullable().default(null),
});
export type AskAboutLectureRequest = z.infer<typeof AskAboutLectureRequest>;

export const MyQuestionResponse = z.object({ question: MyQuestion });
export type MyQuestionResponse = z.infer<typeof MyQuestionResponse>;

/**
 * PATCH /api/questions/[questionId] (student member, own question) → MyQuestionResponse.
 * Private feedback only: neither outcome shares anything. Only an "answered" question can change; else 409.
 */
export const QuestionOutcomeRequest = z.object({
  outcome: z.enum(["understood", "still_unclear"]),
});
export type QuestionOutcomeRequest = z.infer<typeof QuestionOutcomeRequest>;

/**
 * POST /api/questions/[questionId]/share (student member, own question) → MyQuestionResponse.
 * Adds the question to the lecture's class doubts without the student's name, worded as the student edited it.
 * Already shared → 409.
 */
export const ShareQuestionRequest = z.object({ text: QuestionText });
export type ShareQuestionRequest = z.infer<typeof ShareQuestionRequest>;

/** PUT and DELETE /api/doubts/[doubtId]/vote (student; not on their own doubt → 409) */
export const ClassDoubtResponse = z.object({ doubt: ClassDoubt });
export type ClassDoubtResponse = z.infer<typeof ClassDoubtResponse>;

export const MyQuestionListItem = MyQuestion.extend({
  lectureTitle: z.string(),
});
export type MyQuestionListItem = z.infer<typeof MyQuestionListItem>;

/** Server-rendered "My doubts" — the student's questions across all lectures, newest first */
