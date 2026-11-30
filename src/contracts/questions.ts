import { z } from "zod";

export const QuestionText = z.string().trim().min(1).max(1000);

/**
 * POST /api/classes/[classId]/questions/transcribe (student), multipart/form-data: `audio` (file).
 * Language hints come from the student's answer language; key terms and corrections from the class glossary.
 */
export const TranscribeQuestionResponse = z.object({
  heardText: z.string(),
  correctedText: z.string(),
});
export type TranscribeQuestionResponse = z.infer<
  typeof TranscribeQuestionResponse
>;
