import { z } from "zod";
import { FOLLOW_UP_KINDS, HOME_LANGUAGES, MAX_ANSWER_REFERENCES } from "./enums";
import { Id, IsoDateTime } from "./common";

export const QuestionText = z.string().trim().min(1).max(1000);

/**
 * POST /api/classes/[classId]/questions/transcribe (student), multipart/form-data:
 * `audio` (file). Language hints come from the student's profile.
 */
export const GlossaryAmbiguity = z.object({
  heard: z.string(),
  candidates: z.array(z.string()).min(2),
});
export type GlossaryAmbiguity = z.infer<typeof GlossaryAmbiguity>;

export const TranscribeQuestionResponse = z.object({
  heardText: z.string(),
  correctedText: z.string(),
  detectedLanguages: z.array(z.string()),
  ambiguity: GlossaryAmbiguity.nullable(),
});
export type TranscribeQuestionResponse = z.infer<typeof TranscribeQuestionResponse>;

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
  heardText: z.string(),
  finalText: QuestionText,
  parentQuestionId: Id.nullable(),
  followUp: z.enum(FOLLOW_UP_KINDS).nullable(),
  replyLanguage: z.enum(HOME_LANGUAGES).nullable(),
});
export type AskQuestionRequest = z.infer<typeof AskQuestionRequest>;

export const Answer = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("from_class"),
    text: z.string(),
    references: z.array(AnswerReference).min(1).max(MAX_ANSWER_REFERENCES),
  }),
  z.object({ kind: z.literal("not_covered") }),
  z.object({ kind: z.literal("from_textbook"), text: z.string() }),
]);
export type Answer = z.infer<typeof Answer>;

export const AskQuestionResponse = z.object({
  questionId: Id,
  answer: Answer,
});
export type AskQuestionResponse = z.infer<typeof AskQuestionResponse>;

/** POST /api/questions/[questionId]/textbook (student) — answers a not-covered question from the curriculum */
export const TextbookAnswerResponse = AskQuestionResponse;
export type TextbookAnswerResponse = AskQuestionResponse;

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
