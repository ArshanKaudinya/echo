import type { AdapterFailure, LanguageModel } from "@/contracts/adapters";
import type { GlossaryTerm } from "@/contracts/glossary";
import { buildGlossaryRequest, parseGlossaryTerms } from "./extract-glossary";
import type { GlossaryLecture } from "./glossary-store";

export interface GlossaryDependencies {
  languageModel: Pick<LanguageModel, "complete">;
  readLectureTranscript(lectureId: string): Promise<string>;
  replaceLectureTerms(lecture: GlossaryLecture, terms: readonly string[]): Promise<GlossaryTerm[]>;
}

export type GlossaryOutcome = { ok: true; terms: GlossaryTerm[] } | AdapterFailure;

/** One language-model call per lecture; a lecture with no transcript gets an empty glossary without one. */
export async function buildLectureGlossary(deps: GlossaryDependencies, lecture: GlossaryLecture): Promise<GlossaryOutcome> {
  const transcript = (await deps.readLectureTranscript(lecture.id)).trim();
  if (transcript === "") return { ok: true, terms: await deps.replaceLectureTerms(lecture, []) };

  const completion = await deps.languageModel.complete(buildGlossaryRequest(transcript));
  if (!completion.ok) return completion;

  const terms = parseGlossaryTerms(completion.value.text);
  if (terms === null) return { ok: false, reason: "provider_error", message: "The glossary reply was not the expected JSON." };
  return { ok: true, terms: await deps.replaceLectureTerms(lecture, terms) };
}
