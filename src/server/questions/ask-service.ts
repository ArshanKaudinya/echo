import type { AdapterFailure, Embeddings, LanguageModel } from "@/contracts/adapters";
import { MAX_ANSWER_REFERENCES, type FollowUpKind } from "@/contracts/enums";
import type { AnswerReference, AskQuestionResponse } from "@/contracts/questions";
import { parseClassAnswer, parseTextbookAnswer } from "./answer-parsing";
import {
  buildClassAnswerRequest,
  buildTextbookAnswerRequest,
  labelSegments,
  labelTeacherAnswers,
  requestOf,
  type ConversationTurn,
  type StudentRequest,
} from "./answer-prompts";
import type { LoggedQuestion, QuestionLogEntry } from "./question-log";
import type { RetrievedSegment } from "./retrieval";
import type { RelevantTeacherAnswer } from "./teacher-answers";

export interface AskDependencies {
  embeddings: Pick<Embeddings, "embed">;
  languageModel: Pick<LanguageModel, "complete">;
  findNearestSegments(classId: string, queryEmbedding: readonly number[]): Promise<RetrievedSegment[]>;
  findRelevantTeacherAnswers(classId: string, queryEmbedding: readonly number[]): Promise<RelevantTeacherAnswer[]>;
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

  const request = requestOf({ finalText: input.finalText, followUpKind: input.followUp?.kind ?? null });
  const log = (
    fields: Pick<QuestionLogEntry, "answer" | "notCovered" | "segmentIds" | "embedding">,
  ): Promise<string> =>
    deps.logQuestion({
      classId: input.classId,
      studentId: input.studentId,
      parentQuestionId: parent?.id ?? null,
      followUpKind: input.followUp?.kind ?? null,
      heardText: input.heardText,
      finalText: input.finalText,
      ...fields,
    });

  if (parent?.notCovered) {
    const textbook = await completeFromTextbook(deps, thread, request);
    if (!textbook.ok) return textbook;
    const questionId = await log({ answer: textbook.text, notCovered: true, segmentIds: [], embedding: null });
    return { ok: true, response: { questionId, answer: { kind: "from_textbook", text: textbook.text } } };
  }

  const root = thread[0] ?? null;
  const queryEmbedding = root?.embedding ?? (await embedQuery(deps, root?.finalText ?? input.finalText));
  if (!Array.isArray(queryEmbedding)) return queryEmbedding;
  const loggedEmbedding = root ? null : queryEmbedding;

  const [segments, teacherAnswers] = await Promise.all([
    deps.findNearestSegments(input.classId, queryEmbedding),
    deps.findRelevantTeacherAnswers(input.classId, queryEmbedding),
  ]);
  const notCovered = async (): Promise<AskOutcome> => {
    const questionId = await log({ answer: null, notCovered: true, segmentIds: [], embedding: loggedEmbedding });
    return { ok: true, response: { questionId, answer: { kind: "not_covered" } } };
  };
  if (segments.length === 0 && teacherAnswers.length === 0) return notCovered();

  const segmentsByLabel = labelSegments(segments);
  const teacherAnswersByLabel = labelTeacherAnswers(teacherAnswers);
  const completion = await deps.languageModel.complete(
    buildClassAnswerRequest(thread, request, segmentsByLabel, teacherAnswersByLabel),
  );
  if (!completion.ok) return failed(fromAdapter("language_model", completion));

  const parsed = parseClassAnswer(completion.value.text, segmentsByLabel, teacherAnswersByLabel);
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
      if (parsed.segments.length === 0) {
        const behindCorrections = distinctReferences(
          parsed.teacherAnswers.flatMap((teacherAnswer) => teacherAnswer.references),
        ).slice(0, MAX_ANSWER_REFERENCES);
        const questionId = await log({
          answer: parsed.text,
          notCovered: false,
          segmentIds: behindCorrections.map((reference) => reference.segmentId),
          embedding: loggedEmbedding,
        });
        return { ok: true, response: { questionId, answer: { kind: "from_teacher", text: parsed.text } } };
      }
      const references = distinctReferences([
        ...parsed.segments.map((segment) => segment.reference),
        ...parsed.teacherAnswers.flatMap((teacherAnswer) => teacherAnswer.references),
      ]).slice(0, MAX_ANSWER_REFERENCES);
      const questionId = await log({
        answer: parsed.text,
        notCovered: false,
        segmentIds: references.map((reference) => reference.segmentId),
        embedding: loggedEmbedding,
      });
      return {
        ok: true,
        response: {
          questionId,
          answer: {
            kind: "from_class",
            text: parsed.text,
            references,
            checkedByTeacher: parsed.teacherAnswers.length > 0,
          },
        },
      };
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

  const textbook = await completeFromTextbook(deps, thread.slice(0, -1), requestOf(question));
  if (!textbook.ok) return textbook;
  return answered(await deps.saveTextbookAnswer(question.id, textbook.text));
}

async function embedQuery(deps: AskDependencies, text: string): Promise<number[] | { ok: false; failure: AskFailure }> {
  const embedded = await deps.embeddings.embed([text], "query");
  if (!embedded.ok) return failed(fromAdapter("embeddings", embedded));
  return (
    embedded.value[0] ??
    failed({ reason: "provider_error", service: "embeddings", message: "No embedding was returned." })
  );
}

async function completeFromTextbook(
  deps: AskDependencies,
  earlierTurns: readonly ConversationTurn[],
  request: StudentRequest,
): Promise<{ ok: true; text: string } | { ok: false; failure: AskFailure }> {
  const completion = await deps.languageModel.complete(buildTextbookAnswerRequest(earlierTurns, request));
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

function distinctReferences(references: readonly AnswerReference[]): AnswerReference[] {
  const seen = new Set<string>();
  return references.filter((reference) => {
    if (seen.has(reference.segmentId)) return false;
    seen.add(reference.segmentId);
    return true;
  });
}

function fromAdapter(service: AiService, failure: AdapterFailure): AskFailure {
  return failure.reason === "key_not_set"
    ? { reason: "key_not_set", service, missing: failure.missing }
    : { reason: "provider_error", service, message: failure.message };
}

function failed(failure: AskFailure): { ok: false; failure: AskFailure } {
  return { ok: false, failure };
}
