import { z } from "zod";
import { PRACTICE_SELF_ASSESSMENTS, QUESTION_STATUSES } from "./enums";
import { Id, IsoDateTime } from "./common";
import { LineAskCount, LineRef, TranscriptLine } from "./lines";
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
  /** Null until the student first opens the lecture; that is what "New" means. */
  positionMs: z.number().int().nonnegative().nullable(),
});
export type StudentLectureSummary = z.infer<typeof StudentLectureSummary>;

/** GET (server-rendered) — every published lecture across the classes the student has joined, newest first */

/** One stored audio file; together the chunks cover the lecture's timeline in order. */
export const AudioChunk = z.object({
  segmentId: Id,
  startMs: z.number().int().nonnegative(),
  endMs: z.number().int().nonnegative(),
  audioUrl: z.string(),
});
export type AudioChunk = z.infer<typeof AudioChunk>;

/** What a student sees for their own question; "cleared" means the teacher took its class doubt up in class. */
export const MY_QUESTION_STATUSES = [...QUESTION_STATUSES, "cleared"] as const;
export const MyQuestionStatus = z.enum(MY_QUESTION_STATUSES);
export type MyQuestionStatus = z.infer<typeof MyQuestionStatus>;

/**
 * `citedLine` null means the lecture did not cover the question: `answer` is then a fixed "not in this lecture" message,
 * never model text, and nothing may be presented as the teacher's support for it.
 */
export const MyQuestion = z.object({
  id: Id,
  lectureId: Id,
  text: z.string(),
  contextLine: LineRef.nullable(),
  citedLine: LineRef.nullable(),
  answer: z.string(),
  status: MyQuestionStatus,
  /** The student chose to add it to the lecture's class doubts, without their name. */
  sharedWithClass: z.boolean(),
  createdAt: IsoDateTime,
});
export type MyQuestion = z.infer<typeof MyQuestion>;

/** A still-unclear doubt on a lecture. Anonymous: never identifies its author, only whether the viewer posted it. */
export const ClassDoubt = z.object({
  id: Id,
  text: z.string(),
  answer: z.string().nullable(),
  citedLine: LineRef.nullable(),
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

/** The lecture's "try a new example" question. The teacher's answer is only present once the student has tried. */
export const StudentPractice = z.object({
  question: z.string(),
  myAttempt: PracticeAttempt.nullable(),
  answer: z.string().nullable(),
});
export type StudentPractice = z.infer<typeof StudentPractice>;

export const PracticeResponseText = z.string().trim().min(1).max(2000);

/**
 * POST /api/lectures/[lectureId]/practice/attempt (student member, published lecture with a practice question).
 * Sending `response` records or replaces the try; sending only `selfAssessment` rates the existing try (no try → 409).
 */
export const PracticeAttemptRequest = z.union([
  z.object({ response: PracticeResponseText }),
  z.object({ selfAssessment: PracticeSelfAssessment }),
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
});
export type StudentLectureView = z.infer<typeof StudentLectureView>;

/** POST /api/lectures/[lectureId]/progress (student) → 204. Also sent with navigator.sendBeacon. */
export const SaveProgressRequest = z.object({ positionMs: z.number().int().nonnegative().max(6 * 60 * 60 * 1000) });
export type SaveProgressRequest = z.infer<typeof SaveProgressRequest>;

/** POST /api/lectures/[lectureId]/questions (student) — answered from that lecture in the student's answer language */
export const AskAboutLectureRequest = z.object({
  /** New per submission and reused on retry: a repeated id returns the question it already created. */
  requestId: Id,
  heardText: z.string().max(2000),
  text: QuestionText,
  contextLineId: Id.nullable(),
});
export type AskAboutLectureRequest = z.infer<typeof AskAboutLectureRequest>;

export const MyQuestionResponse = z.object({ question: MyQuestion });
export type MyQuestionResponse = z.infer<typeof MyQuestionResponse>;

/**
 * PATCH /api/questions/[questionId] (student member, own question) → MyQuestionResponse.
 * Private feedback only: neither outcome shares anything. Only an "answered" question can change; else 409.
 */
export const QuestionOutcomeRequest = z.object({ outcome: z.enum(["understood", "still_unclear"]) });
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

export const MyQuestionListItem = MyQuestion.extend({ lectureTitle: z.string() });
export type MyQuestionListItem = z.infer<typeof MyQuestionListItem>;

/** Server-rendered "My doubts" — the student's questions across all lectures, newest first */
