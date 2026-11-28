import { z } from "zod";
import { FOLLOW_UP_KINDS, MAX_ANSWER_REFERENCES } from "./enums";
import { Id, IsoDateTime } from "./common";

export const QuestionText = z.string().trim().min(1).max(1000);

export const GlossaryAmbiguity = z.object({
  heard: z.string(),
  candidates: z.array(z.string()).min(2),
});
export type GlossaryAmbiguity = z.infer<typeof GlossaryAmbiguity>;

/**
 * POST /api/classes/[classId]/questions/transcribe (student), multipart/form-data: `audio` (file).
 * Language hints come from the student's home language; key terms and corrections from the class glossary.
 */
export const TranscribeQuestionResponse = z.object({
  heardText: z.string(),
  correctedText: z.string(),
  detectedLanguages: z.array(z.string()),
  ambiguity: GlossaryAmbiguity.nullable(),
});
export type TranscribeQuestionResponse = z.infer<typeof TranscribeQuestionResponse>;

const TextbookAnswer = z.object({ kind: z.literal("from_textbook"), text: z.string() });

export const AnswerReference = z.object({
  segmentId: Id,
  lectureId: Id,
  lectureTopic: z.string(),
  lectureStartedAt: IsoDateTime,
  startMs: z.number().int().nonnegative(),
  audioUrl: z.string(),
});
export type AnswerReference = z.infer<typeof AnswerReference>;

/** POST /api/classes/[classId]/questions (student) */
export const AskQuestionRequest = z.object({
  heardText: z.string().max(2000),
  finalText: QuestionText,
  parentQuestionId: Id.nullable(),
  followUp: z.enum(FOLLOW_UP_KINDS).nullable(),
});
export type AskQuestionRequest = z.infer<typeof AskQuestionRequest>;

export const Answer = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("from_class"),
    text: z.string(),
    references: z.array(AnswerReference).min(1).max(MAX_ANSWER_REFERENCES),
    /** A teacher's corrected answer to a similar question was used alongside the class segments. */
    checkedByTeacher: z.boolean(),
  }),
  /** Answered only from a teacher's corrected answer to a similar question. */
  z.object({ kind: z.literal("from_teacher"), text: z.string() }),
  z.object({ kind: z.literal("not_covered") }),
  TextbookAnswer,
]);
export type Answer = z.infer<typeof Answer>;

export const AskQuestionResponse = z.object({
  questionId: Id,
  answer: Answer,
});
export type AskQuestionResponse = z.infer<typeof AskQuestionResponse>;

/** POST /api/questions/[questionId]/textbook (student) — answers a not-covered question from the curriculum */
export const TextbookAnswerResponse = z.object({
  questionId: Id,
  answer: TextbookAnswer,
});
export type TextbookAnswerResponse = z.infer<typeof TextbookAnswerResponse>;

/** Teacher review of AI answers */
export const ReviewedQuestion = z.object({
  id: Id,
  finalText: z.string(),
  answer: z.string().nullable(),
  notCovered: z.boolean(),
  teacherAnswer: z.string().nullable(),
  references: z.array(AnswerReference),
  createdAt: IsoDateTime,
});
export type ReviewedQuestion = z.infer<typeof ReviewedQuestion>;

/** GET /api/lectures/[lectureId]/questions (teacher) */
export const ListReviewedQuestionsResponse = z.object({ questions: z.array(ReviewedQuestion) });
export type ListReviewedQuestionsResponse = z.infer<typeof ListReviewedQuestionsResponse>;

/** PUT /api/questions/[questionId]/teacher-answer (teacher) — "Edit answer" */
export const CorrectAnswerRequest = z.object({ teacherAnswer: z.string().trim().min(1).max(2000) });
export type CorrectAnswerRequest = z.infer<typeof CorrectAnswerRequest>;

export const CorrectAnswerResponse = z.object({ question: ReviewedQuestion });
export type CorrectAnswerResponse = z.infer<typeof CorrectAnswerResponse>;
