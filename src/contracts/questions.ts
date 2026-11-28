import { z } from "zod";

export const QuestionText = z.string().trim().min(1).max(1000);

export const GlossaryAmbiguity = z.object({
  heard: z.string(),
  candidates: z.array(z.string()).min(2),
});
export type GlossaryAmbiguity = z.infer<typeof GlossaryAmbiguity>;

/**
 * POST /api/classes/[classId]/questions/transcribe (student), multipart/form-data: `audio` (file).
 * Language hints come from the student's answer language; key terms and corrections from the class glossary.
 */
export const TranscribeQuestionResponse = z.object({
  heardText: z.string(),
  correctedText: z.string(),
  detectedLanguages: z.array(z.string()),
  ambiguity: GlossaryAmbiguity.nullable(),
});
export type TranscribeQuestionResponse = z.infer<typeof TranscribeQuestionResponse>;
