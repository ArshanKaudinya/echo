import "server-only";
import { getLanguageModel } from "@/server/adapters";
import type { GlossaryDependencies } from "./build-lecture-glossary";
import { readLectureTranscript, replaceLectureTerms } from "./glossary-store";

export function glossaryDependencies(): GlossaryDependencies {
  return { languageModel: getLanguageModel(), readLectureTranscript, replaceLectureTerms };
}
