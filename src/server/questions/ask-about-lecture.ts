import type { AdapterFailure, Embeddings, LanguageModel } from "@/contracts/adapters";
import type { AnswerLanguage } from "@/contracts/enums";
import type { LineRef, TranscriptLine } from "@/contracts/lines";
import type { MyQuestion } from "@/contracts/student";
import { parseLineAnswer } from "./line-answer-parsing";
import { buildLineAnswerRequest, labelLines } from "./line-prompt";
import type { LectureQuestionEntry } from "./my-questions";

/** What the student reads when the lecture has no transcript to answer from, so no model call can help. */
const NOTHING_TO_ANSWER_FROM: Record<AnswerLanguage, string> = {
  en: "I couldn't find this in the lecture. Mark it as still unclear and your teacher can take it up in class.",
  hinglish:
    "Yeh mujhe lecture mein nahi mila. Ise still unclear mark karo, tumhare teacher class mein samjha denge.",
  hi: "यह मुझे लेक्चर में नहीं मिला। इसे “अभी भी समझ नहीं आया” पर मार्क करो, तुम्हारे टीचर इसे क्लास में समझा देंगे।",
};

export interface AskAboutLectureDependencies {
  embeddings: Pick<Embeddings, "embed">;
  languageModel: Pick<LanguageModel, "complete">;
  findNearestLectureLines(lectureId: string, queryEmbedding: readonly number[]): Promise<TranscriptLine[]>;
  findLinesAround(lectureId: string, lineId: string): Promise<TranscriptLine[]>;
  saveLectureQuestion(entry: LectureQuestionEntry): Promise<{ id: string; createdAt: string }>;
}

export interface AskAboutLectureInput {
  lecture: { id: string; classId: string; topic: string };
  studentId: string;
  requestId: string;
  heardText: string;
  finalText: string;
  contextLineId: string | null;
  answerLanguage: AnswerLanguage;
}

export type AiService = "embeddings" | "language_model";

export type AskAboutLectureFailure =
  | { reason: "context_line_not_found" }
  | { reason: "key_not_set"; service: AiService; missing: readonly string[] }
  | { reason: "provider_error"; service: AiService; message: string };

export type AskAboutLectureOutcome = { ok: true; question: MyQuestion } | { ok: false; failure: AskAboutLectureFailure };

export async function askAboutLecture(
  deps: AskAboutLectureDependencies,
  input: AskAboutLectureInput,
): Promise<AskAboutLectureOutcome> {
  const contextLines = input.contextLineId ? await deps.findLinesAround(input.lecture.id, input.contextLineId) : [];
  const contextLine = contextLines.find((line) => line.id === input.contextLineId) ?? null;
  if (input.contextLineId && !contextLine) return failed({ reason: "context_line_not_found" });

  const embedded = await deps.embeddings.embed([input.finalText], "query");
  if (!embedded.ok) return failed(fromAdapter("embeddings", embedded));
  const queryEmbedding = embedded.value[0];
  if (!queryEmbedding) {
    return failed({ reason: "provider_error", service: "embeddings", message: "No embedding was returned." });
  }

  const nearestLines = await deps.findNearestLectureLines(input.lecture.id, queryEmbedding);
  const lines = inTimeOrder([...nearestLines, ...contextLines]);

  const save = async (answer: string, citedLine: TranscriptLine | null): Promise<AskAboutLectureOutcome> => {
    const saved = await deps.saveLectureQuestion({
      classId: input.lecture.classId,
      lectureId: input.lecture.id,
      studentId: input.studentId,
      requestId: input.requestId,
      heardText: input.heardText,
      finalText: input.finalText,
      answer,
      contextLineId: contextLine?.id ?? null,
      citedLineId: citedLine?.id ?? null,
    });
    return {
      ok: true,
      question: {
        id: saved.id,
        lectureId: input.lecture.id,
        text: input.finalText,
        contextLine: contextLine && lineRef(contextLine),
        citedLine: citedLine && lineRef(citedLine),
        answer,
        status: "answered",
        sharedWithClass: false,
        createdAt: saved.createdAt,
      },
    };
  };

  if (lines.length === 0) return save(NOTHING_TO_ANSWER_FROM[input.answerLanguage], null);

  const linesByLabel = labelLines(lines);
  const contextLabel = [...linesByLabel].find(([, line]) => line.id === contextLine?.id)?.[0] ?? null;
  const completion = await deps.languageModel.complete(
    buildLineAnswerRequest(
      {
        lectureTopic: input.lecture.topic,
        question: input.finalText,
        contextLabel,
        answerLanguage: input.answerLanguage,
      },
      linesByLabel,
    ),
  );
  if (!completion.ok) return failed(fromAdapter("language_model", completion));

  const parsed = parseLineAnswer(completion.value.text, linesByLabel);
  if (parsed.kind === "malformed") {
    return failed({
      reason: "provider_error",
      service: "language_model",
      message: `Unreadable line answer: ${completion.value.text.slice(0, 200)}`,
    });
  }
  return save(parsed.text, parsed.line);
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
