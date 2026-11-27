import { z } from "zod";
import { Id } from "./common";

export const GlossaryTerm = z.object({
  id: Id,
  term: z.string(),
});
export type GlossaryTerm = z.infer<typeof GlossaryTerm>;

/** GET /api/classes/[classId]/glossary (teacher) — terms built from the class's transcripts */
export const ListGlossaryResponse = z.object({ terms: z.array(GlossaryTerm) });
export type ListGlossaryResponse = z.infer<typeof ListGlossaryResponse>;
