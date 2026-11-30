import type { AdapterFailure, Embeddings, LanguageModel } from "@/contracts/adapters";
import type { AbstainReason, AnswerLanguage } from "@/contracts/enums";
import type { LineRef, TranscriptLine } from "@/contracts/lines";
import type { MyQuestion } from "@/contracts/student";
import { parseLineAnswer } from "./line-answer-parsing";
import { buildLineAnswerRequest, labelLines } from "./line-prompt";
import type { LectureQuestionEntry, ParentQuestion, SaveLectureQuestionResult } from "./my-questions";

/** Saved as the answer whenever no line of the lecture supports one, in place of anything the model wrote. */
const ABSTAIN_ANSWERS: Record<AbstainReason, Record<AnswerLanguage, string>> = {
  no_match: {
    en: "I couldn't find this in the lecture's lines.",
    hinglish: "Mujhe yeh lecture ki lines mein nahi mila.",
    hi: "मुझे यह लेक्चर की लाइनों में नहीं मिला।",
  },
  captions_incomplete: {
    en: "Parts of this lecture have no captions yet, so I couldn't check those.",
    hinglish: "Is lecture ke kuch hisson ke captions abhi nahi hain, isliye unhe check nahi kiya ja saka.",
    hi: "इस लेक्चर के कुछ हिस्सों के कैप्शन अभी नहीं हैं, इसलिए उन्हें चेक नहीं किया जा सका।",
  },
};

export interface AskAboutLectureDependencies {
  embeddings: Pick<Embeddings, "embed">;
  languageModel: Pick<LanguageModel, "complete">;
  lectureHasLines(lectureId: string): Promise<boolean>;
  lectureHasUncaptionedParts(lectureId: string): Promise<boolean>;
  findNearestLectureLines(lectureId: string, queryEmbedding: readonly number[]): Promise<TranscriptLine[]>;
  findLinesAround(lectureId: string, lineId: string): Promise<TranscriptLine[]>;
  findParentQuestion(questionId: string, studentId: string, lectureId: string): Promise<ParentQuestion | null>;
  saveLectureQuestion(entry: LectureQuestionEntry): Promise<SaveLectureQuestionResult>;
  findMyQuestionByRequest(studentId: string, requestId: string): Promise<MyQuestion | null>;
}

export interface AskAboutLectureInput {
  lecture: { id: string; classId: string; topic: string };
  studentId: string;
  requestId: string;
  heardText: string;
  finalText: string;
  contextLineId: string | null;
  /** The student's own earlier question on this lecture that this one asks to explain more simply. */
  followUpOf: string | null;
  answerLanguage: AnswerLanguage;
}

export type AiService = "embeddings" | "language_model";

export type AskAboutLectureFailure =
  | { reason: "context_line_not_found" }
  | { reason: "parent_question_not_found" }
  | { reason: "follow_up_context_changed" }
  | { reason: "key_not_set"; service: AiService; missing: readonly string[] }
  | { reason: "provider_error"; service: AiService; message: string };

/** `created` is false when the request id was already used, and the question it created is returned instead. */
export type AskAboutLectureOutcome =
  | { ok: true; question: MyQuestion; created: boolean }
  | { ok: false; failure: AskAboutLectureFailure };

type LectureAnswer = { kind: "cited"; text: string; line: TranscriptLine } | { kind: "abstained"; reason: AbstainReason };

/**
 * A follow-up keeps its parent's context line and answers only from the lines around the parent's context and cited
 * lines; any other question searches the whole lecture.
 */
export async function askAboutLecture(
  deps: AskAboutLectureDependencies,
  input: AskAboutLectureInput,
): Promise<AskAboutLectureOutcome> {
  const parent = input.followUpOf
    ? await deps.findParentQuestion(input.followUpOf, input.studentId, input.lecture.id)
    : null;
  if (input.followUpOf && !parent) return failed({ reason: "parent_question_not_found" });
  if (parent && input.contextLineId !== null && input.contextLineId !== parent.contextLineId) {
    return failed({ reason: "follow_up_context_changed" });
  }

  const contextLineId = parent ? parent.contextLineId : input.contextLineId;
  const contextLines = contextLineId ? await deps.findLinesAround(input.lecture.id, contextLineId) : [];
  const contextLine = contextLines.find((line) => line.id === contextLineId) ?? null;
  if (contextLineId && !contextLine) return failed({ reason: "context_line_not_found" });

  const save = async (answer: LectureAnswer): Promise<AskAboutLectureOutcome> => {
    const citedLine = answer.kind === "cited" ? answer.line : null;
    const answerText = answer.kind === "cited" ? answer.text : ABSTAIN_ANSWERS[answer.reason][input.answerLanguage];
    const abstainReason = answer.kind === "abstained" ? answer.reason : null;
    const saved = await deps.saveLectureQuestion({
      classId: input.lecture.classId,
      lectureId: input.lecture.id,
      studentId: input.studentId,
      requestId: input.requestId,
      heardText: input.heardText,
      finalText: input.finalText,
      answer: answerText,
      abstainReason,
      contextLineId: contextLine?.id ?? null,
      citedLineId: citedLine?.id ?? null,
      parentQuestionId: parent?.id ?? null,
    });
    switch (saved.kind) {
      case "context_line_missing":
        return failed({ reason: "context_line_not_found" });
      case "cited_line_missing":
        return abstain();
      case "duplicate_request": {
        const existing = await deps.findMyQuestionByRequest(input.studentId, input.requestId);
        if (!existing) throw new Error(`Request ${input.requestId} already created a question the student can't see.`);
        return { ok: true, question: existing, created: false };
      }
      case "saved":
        return {
          ok: true,
          created: true,
          question: {
            id: saved.id,
            lectureId: input.lecture.id,
            followUpOf: parent?.id ?? null,
            text: input.finalText,
            contextLine: contextLine && lineRef(contextLine),
            citedLine: citedLine && lineRef(citedLine),
            answer: answerText,
            abstainReason,
            status: "answered",
            sharedWithClass: false,
            teacherReply: null,
            createdAt: saved.createdAt,
          },
        };
    }
  };

  const abstain = async (): Promise<AskAboutLectureOutcome> => {
    const captionsIncomplete = await deps.lectureHasUncaptionedParts(input.lecture.id);
    return save({ kind: "abstained", reason: captionsIncomplete ? "captions_incomplete" : "no_match" });
  };

  let lines: TranscriptLine[];
  if (parent) {
    const aroundCitedLine = parent.citedLineId ? await deps.findLinesAround(input.lecture.id, parent.citedLineId) : [];
    lines = inTimeOrder([...contextLines, ...aroundCitedLine]);
  } else {
    if (!contextLine && !(await deps.lectureHasLines(input.lecture.id))) return abstain();
    const nearest = await findNearestLines(deps, input, { canFallBackToContext: contextLine !== null });
    if (!nearest.ok) return failed(nearest.failure);
    lines = inTimeOrder([...nearest.lines, ...contextLines]);
  }
  if (lines.length === 0) return abstain();

  const linesByLabel = labelLines(lines);
  const contextLabel = [...linesByLabel].find(([, line]) => line.id === contextLine?.id)?.[0] ?? null;
  const completion = await deps.languageModel.complete(
    buildLineAnswerRequest(
      {
        lectureTopic: input.lecture.topic,
        question: input.finalText,
        contextLabel,
        answerLanguage: input.answerLanguage,
        earlier: parent && { question: parent.text, answer: parent.answer },
      },
      linesByLabel,
    ),
  );
  if (!completion.ok) return failed(fromAdapter("language_model", completion));

  const parsed = parseLineAnswer(completion.value.text, linesByLabel);
  switch (parsed.kind) {
    case "malformed":
      return failed({
        reason: "provider_error",
        service: "language_model",
        message: `Unreadable line answer: ${completion.value.text.slice(0, 200)}`,
      });
    case "uncited":
      return abstain();
    case "cited":
      return save(parsed);
  }
}

type NearestLines = { ok: true; lines: TranscriptLine[] } | { ok: false; failure: AskAboutLectureFailure };

/** When search fails but the student asked from a line, the lines around it are still enough to answer from. */
async function findNearestLines(
  deps: AskAboutLectureDependencies,
  input: AskAboutLectureInput,
  { canFallBackToContext }: { canFallBackToContext: boolean },
): Promise<NearestLines> {
  const contextOnly = (cause: string): NearestLines => {
    console.warn(`[questions] ${cause}; answering from the lines around the asked line only`);
    return { ok: true, lines: [] };
  };

  const embedded = await deps.embeddings.embed([input.finalText], "query");
  const queryEmbedding = embedded.ok ? embedded.value[0] : undefined;
  if (!queryEmbedding) {
    const failure: AskAboutLectureFailure = embedded.ok
      ? { reason: "provider_error", service: "embeddings", message: "No embedding was returned." }
      : fromAdapter("embeddings", embedded);
    return canFallBackToContext ? contextOnly(`embedding failed (${failure.reason})`) : { ok: false, failure };
  }

  try {
    return { ok: true, lines: await deps.findNearestLectureLines(input.lecture.id, queryEmbedding) };
  } catch (error) {
    if (!canFallBackToContext) throw error;
    return contextOnly(`vector search failed (${error instanceof Error ? error.message : String(error)})`);
  }
}

function inTimeOrder(lines: readonly TranscriptLine[]): TranscriptLine[] {
  const distinct = new Map(lines.map((line) => [line.id, line]));
  return [...distinct.values()].sort((a, b) => a.startMs - b.startMs || a.id.localeCompare(b.id));
}

function lineRef(line: TranscriptLine): LineRef {
  return { id: line.id, startMs: line.startMs, text: line.text };
}

function fromAdapter(service: AiService, failure: AdapterFailure): AskAboutLectureFailure {
  return failure.reason === "key_not_set"
    ? { reason: "key_not_set", service, missing: failure.missing }
    : { reason: "provider_error", service, message: failure.message };
}

function failed(failure: AskAboutLectureFailure): { ok: false; failure: AskAboutLectureFailure } {
  return { ok: false, failure };
}
