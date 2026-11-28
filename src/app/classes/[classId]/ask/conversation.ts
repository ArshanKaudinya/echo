import type { FollowUpKind } from "@/contracts/enums";
import type { Answer, GlossaryAmbiguity } from "@/contracts/questions";
import type { ApiFailure } from "@/app/call-api";

export type SpokenAnswer = Exclude<Answer, { kind: "not_covered" }>;

/** `said` is the student's reply as shown in their bubble: the button they tapped or the words they spoke. */
export type TextbookOffer =
  | { status: "offered"; error: string | null }
  | { status: "fetching"; said: string }
  | { status: "declined"; said: string };

export type Reply =
  | { status: "unsent" }
  | { status: "queued" }
  | { status: "waiting" }
  | { status: "answered"; questionId: string; answer: SpokenAnswer }
  | { status: "not_covered"; questionId: string; textbook: TextbookOffer }
  | { status: "failed"; failure: ApiFailure };

export type DoubtOffer =
  | { status: "offered" }
  | { status: "posting"; said: string }
  | { status: "posted"; said: string }
  | { status: "declined"; said: string }
  | { status: "failed"; said: string; message: string };

/** "Did you mean A or B?", asked before the question is sent; `said` stays null until the student picks. */
export interface Clarification {
  ambiguity: GlossaryAmbiguity;
  said: string | null;
}

export interface AskedQuestion {
  /** What speech-to-text heard; empty for typed questions and follow-ups. */
  heardText: string;
  draft: string;
  askedText: string;
  followUp: { parentQuestionId: string; kind: FollowUpKind } | null;
  clarification: Clarification | null;
  reply: Reply;
  /** Offered once a new question settles; never for follow-ups. */
  doubt: DoubtOffer | null;
}

export type EntryContent =
  | { kind: "hearing"; queued: boolean }
  | { kind: "note"; text: string }
  | { kind: "question"; question: AskedQuestion };
export type Entry = EntryContent & { id: number };

export type OpenPrompt =
  | { kind: "did_you_mean"; entryId: number; ambiguity: GlossaryAmbiguity }
  | { kind: "textbook"; entryId: number; questionId: string }
  | { kind: "post_doubt"; entryId: number; questionId: string };
export type PromptKind = OpenPrompt["kind"];

/**
 * The one yes/no prompt a reply answers: the first unanswered prompt of the latest question. Asking anything new lets
 * older prompts lapse, so "haan" can never answer a prompt the student has moved on from.
 */
export function findOpenPrompt(entries: readonly Entry[]): OpenPrompt | null {
  const latest = entries.findLast((entry) => entry.kind === "question");
  if (!latest) return null;
  const { id: entryId, question } = latest;
  const { clarification, reply, doubt } = question;

  if (clarification && clarification.said === null) {
    return { kind: "did_you_mean", entryId, ambiguity: clarification.ambiguity };
  }
  if (reply.status === "not_covered" && reply.textbook.status === "offered") {
    return { kind: "textbook", entryId, questionId: reply.questionId };
  }
  const questionId = reply.status === "answered" || reply.status === "not_covered" ? reply.questionId : null;
  if (questionId && (doubt?.status === "offered" || doubt?.status === "failed")) {
    return { kind: "post_doubt", entryId, questionId };
  }
  return null;
}
