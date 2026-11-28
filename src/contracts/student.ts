import { z } from "zod";
import { QUESTION_STATUSES } from "./enums";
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
export const ListStudentLecturesResponse = z.object({ lectures: z.array(StudentLectureSummary) });
export type ListStudentLecturesResponse = z.infer<typeof ListStudentLecturesResponse>;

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

export const MyQuestion = z.object({
  id: Id,
  lectureId: Id,
  text: z.string(),
  contextLine: LineRef.nullable(),
  citedLine: LineRef.nullable(),
  answer: z.string(),
  status: MyQuestionStatus,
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
});
export type StudentLectureView = z.infer<typeof StudentLectureView>;

/** POST /api/lectures/[lectureId]/progress (student) → 204. Also sent with navigator.sendBeacon. */
export const SaveProgressRequest = z.object({ positionMs: z.number().int().nonnegative().max(6 * 60 * 60 * 1000) });
export type SaveProgressRequest = z.infer<typeof SaveProgressRequest>;

/** POST /api/lectures/[lectureId]/questions (student) — answered from that lecture in the student's answer language */
export const AskAboutLectureRequest = z.object({
  heardText: z.string().max(2000),
  text: QuestionText,
  contextLineId: Id.nullable(),
});
export type AskAboutLectureRequest = z.infer<typeof AskAboutLectureRequest>;

export const MyQuestionResponse = z.object({ question: MyQuestion });
export type MyQuestionResponse = z.infer<typeof MyQuestionResponse>;

/**
 * PATCH /api/questions/[questionId] (student, own question) → MyQuestionResponse.
 * "still_unclear" also adds the question to the lecture's class doubts. Only an "answered" question can change; else 409.
 */
export const QuestionOutcomeRequest = z.object({ outcome: z.enum(["understood", "still_unclear"]) });
export type QuestionOutcomeRequest = z.infer<typeof QuestionOutcomeRequest>;

/** PUT and DELETE /api/doubts/[doubtId]/vote (student; not on their own doubt → 409) */
export const ClassDoubtResponse = z.object({ doubt: ClassDoubt });
export type ClassDoubtResponse = z.infer<typeof ClassDoubtResponse>;

export const MyQuestionListItem = MyQuestion.extend({ lectureTitle: z.string() });
export type MyQuestionListItem = z.infer<typeof MyQuestionListItem>;

/** Server-rendered "My doubts" — the student's questions across all lectures, newest first */
export const ListMyQuestionsResponse = z.object({ questions: z.array(MyQuestionListItem) });
export type ListMyQuestionsResponse = z.infer<typeof ListMyQuestionsResponse>;
