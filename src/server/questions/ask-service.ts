import type { AdapterFailure, Embeddings, LanguageModel } from "@/contracts/adapters";
import type { FollowUpKind } from "@/contracts/enums";
import type { AskQuestionResponse } from "@/contracts/questions";
import { parseClassAnswer, parseTextbookAnswer } from "./answer-parsing";
import {
  buildClassAnswerRequest,
  buildTextbookAnswerRequest,
  labelSegments,
  studentRequestText,
  type ConversationTurn,
} from "./answer-prompts";
import type { LoggedQuestion, QuestionLogEntry } from "./question-log";
import type { RetrievedSegment } from "./retrieval";

export interface AskDependencies {
  embeddings: Pick<Embeddings, "embed">;
  languageModel: Pick<LanguageModel, "complete">;
  findNearestSegments(classId: string, queryEmbedding: readonly number[]): Promise<RetrievedSegment[]>;
  findQuestionThread(questionId: string): Promise<LoggedQuestion[]>;
  logQuestion(entry: QuestionLogEntry): Promise<string>;
  saveTextbookAnswer(questionId: string, answer: string): Promise<string>;
}

export type AiService = "embeddings" | "language_model";

export type AskFailure =
  | { reason: "key_not_set"; service: AiService; missing: readonly string[] }
  | { reason: "provider_error"; service: AiService; message: string }
  | { reason: "question_not_found" }
  | { reason: "nothing_to_follow_up" }
  | { reason: "answered_from_class" };

export type AskOutcome = { ok: true; response: AskQuestionResponse } | { ok: false; failure: AskFailure };

export interface AskInput {
  classId: string;
  studentId: string;
  heardText: string;
  finalText: string;
  followUp: { parentQuestionId: string; kind: FollowUpKind } | null;
}

export async function askQuestion(deps: AskDependencies, input: AskInput): Promise<AskOutcome> {
  const thread = input.followUp ? await deps.findQuestionThread(input.followUp.parentQuestionId) : [];
  const parent = thread.at(-1) ?? null;
  if (input.followUp) {
    if (!parent || parent.studentId !== input.studentId || parent.classId !== input.classId) {
      return failed({ reason: "question_not_found" });
    }
    if (parent.answer === null) return failed({ reason: "nothing_to_follow_up" });
  }

  const studentRequest = studentRequestText(input.finalText, input.followUp?.kind ?? null);
  const log = (answer: string | null, notCovered: boolean, segmentIds: readonly string[]) =>
    deps.logQuestion({
      classId: input.classId,
      studentId: input.studentId,
      parentQuestionId: parent?.id ?? null,
      heardText: input.heardText,
      finalText: input.finalText,
      answer,
      notCovered,
      segmentIds,
    });
  const notCovered = async (): Promise<AskOutcome> => {
    const questionId = await log(null, true, []);
    return { ok: true, response: { questionId, answer: { kind: "not_covered" } } };
  };

  if (parent?.notCovered) {
    const textbook = await completeFromTextbook(deps, thread, studentRequest);
    if (!textbook.ok) return textbook;
    const questionId = await log(textbook.text, true, []);
    return { ok: true, response: { questionId, answer: { kind: "from_textbook", text: textbook.text } } };
  }

  const retrievalText = thread[0]?.finalText ?? input.finalText;
  const embedded = await deps.embeddings.embed([retrievalText], "query");
  if (!embedded.ok) return failed(fromAdapter("embeddings", embedded));
  const queryEmbedding = embedded.value[0];
  if (!queryEmbedding) {
    return failed({ reason: "provider_error", service: "embeddings", message: "No embedding was returned." });
  }

  const segments = await deps.findNearestSegments(input.classId, queryEmbedding);
  if (segments.length === 0) return notCovered();

  const segmentsByLabel = labelSegments(segments);
  const completion = await deps.languageModel.complete(
    buildClassAnswerRequest(thread, studentRequest, segmentsByLabel),
  );
  if (!completion.ok) return failed(fromAdapter("language_model", completion));

  const parsed = parseClassAnswer(completion.value.text, segmentsByLabel);
  switch (parsed.kind) {
    case "malformed":
      return failed({
        reason: "provider_error",
        service: "language_model",
        message: `Unreadable class answer: ${completion.value.text.slice(0, 200)}`,
      });
    case "none":
      return notCovered();
    case "answered": {
      const references = parsed.segments.map((segment) => segment.reference);
      const questionId = await log(
        parsed.text,
        false,
        references.map((reference) => reference.segmentId),
      );
      return { ok: true, response: { questionId, answer: { kind: "from_class", text: parsed.text, references, checkedByTeacher: false } } };
    }
  }
}

export interface TextbookInput {
  questionId: string;
  studentId: string;
}

export async function answerFromTextbook(deps: AskDependencies, input: TextbookInput): Promise<AskOutcome> {
  const thread = await deps.findQuestionThread(input.questionId);
  const question = thread.at(-1);
  if (!question || question.studentId !== input.studentId) return failed({ reason: "question_not_found" });
  if (!question.notCovered) return failed({ reason: "answered_from_class" });

  const answered = (text: string): AskOutcome => ({
    ok: true,
    response: { questionId: question.id, answer: { kind: "from_textbook", text } },
  });
  if (question.answer !== null) return answered(question.answer);

  const textbook = await completeFromTextbook(deps, thread.slice(0, -1), question.finalText);
  if (!textbook.ok) return textbook;
  return answered(await deps.saveTextbookAnswer(question.id, textbook.text));
}

async function completeFromTextbook(
  deps: AskDependencies,
  earlierTurns: readonly ConversationTurn[],
  studentRequest: string,
): Promise<{ ok: true; text: string } | { ok: false; failure: AskFailure }> {
  const completion = await deps.languageModel.complete(buildTextbookAnswerRequest(earlierTurns, studentRequest));
  if (!completion.ok) return failed(fromAdapter("language_model", completion));

  const text = parseTextbookAnswer(completion.value.text);
  if (text === null) {
    return failed({
      reason: "provider_error",
      service: "language_model",
      message: `Unreadable textbook answer: ${completion.value.text.slice(0, 200)}`,
    });
  }
  return { ok: true, text };
}

function fromAdapter(service: AiService, failure: AdapterFailure): AskFailure {
  return failure.reason === "key_not_set"
    ? { reason: "key_not_set", service, missing: failure.missing }
    : { reason: "provider_error", service, message: failure.message };
}

function failed(failure: AskFailure): { ok: false; failure: AskFailure } {
  return { ok: false, failure };
}
