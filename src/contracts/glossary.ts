import { z } from "zod";
import { Id } from "./common";

export const GlossaryTerm = z.object({
  id: Id,
  term: z.string(),
});
export type GlossaryTerm = z.infer<typeof GlossaryTerm>;

/** POST /api/lectures/[lectureId]/glossary (teacher) — rebuilds the terms Echo listens for from the lecture's transcript */
export const BuildGlossaryResponse = z.object({ terms: z.array(GlossaryTerm) });
export type BuildGlossaryResponse = z.infer<typeof BuildGlossaryResponse>;
