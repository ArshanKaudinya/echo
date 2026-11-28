import { describe, expect, it } from "vitest";
import { findOpenPrompt, type AskedQuestion, type Entry } from "./conversation";

const QUESTION_ID = "44444444-4444-4444-8444-444444444444";

function question(fields: Partial<AskedQuestion>): AskedQuestion {
  return {
    heardText: "",
    draft: "What is lee chat lay principle?",
    askedText: "What is lee chat lay principle?",
    followUp: null,
    clarification: null,
    reply: { status: "waiting" },
    doubt: null,
    ...fields,
  };
}

const answered = {
  status: "answered",
  questionId: QUESTION_ID,
  answer: { kind: "from_teacher", text: "It moves to fewer gas moles." },
} as const;

describe("findOpenPrompt", () => {
  it("has no prompt in an empty conversation", () => {
    expect(findOpenPrompt([])).toBeNull();
  });

  it("asks which term was meant before anything else", () => {
    const ambiguity = { heard: "lee chat lay", candidates: ["Le Chatelier", "Leclanche cell"] };
    const entries: Entry[] = [
      {
        id: 3,
        kind: "question",
        question: question({ clarification: { ambiguity, said: null }, reply: { status: "unsent" } }),
      },
    ];

    expect(findOpenPrompt(entries)).toEqual({ kind: "did_you_mean", entryId: 3, ambiguity });
  });

  it("offers the textbook for a not-covered question", () => {
    const entries: Entry[] = [
      {
        id: 1,
        kind: "question",
        question: question({
          reply: { status: "not_covered", questionId: QUESTION_ID, textbook: { status: "offered", error: null } },
        }),
      },
    ];

    expect(findOpenPrompt(entries)).toEqual({ kind: "textbook", entryId: 1, questionId: QUESTION_ID });
  });

  it("offers to post the doubt once the textbook offer is declined", () => {
    const entries: Entry[] = [
      {
        id: 1,
        kind: "question",
        question: question({
          reply: { status: "not_covered", questionId: QUESTION_ID, textbook: { status: "declined", said: "No" } },
          doubt: { status: "offered" },
        }),
      },
    ];

    expect(findOpenPrompt(entries)).toEqual({ kind: "post_doubt", entryId: 1, questionId: QUESTION_ID });
  });

  it("keeps the post prompt open after posting failed, so the student can try again", () => {
    const entries: Entry[] = [
      {
        id: 1,
        kind: "question",
        question: question({ reply: answered, doubt: { status: "failed", said: "haan", message: "Try again." } }),
      },
    ];

    expect(findOpenPrompt(entries)).toEqual({ kind: "post_doubt", entryId: 1, questionId: QUESTION_ID });
  });

  it("has no prompt once the doubt was posted or kept private", () => {
    const posted: Entry[] = [
      { id: 1, kind: "question", question: question({ reply: answered, doubt: { status: "posted", said: "Yes" } }) },
    ];
    const kept: Entry[] = [
      { id: 1, kind: "question", question: question({ reply: answered, doubt: { status: "declined", said: "nahi" } }) },
    ];

    expect(findOpenPrompt(posted)).toBeNull();
    expect(findOpenPrompt(kept)).toBeNull();
  });

  it("lets an earlier question's prompt lapse once a newer question is asked", () => {
    const entries: Entry[] = [
      { id: 1, kind: "question", question: question({ reply: answered, doubt: { status: "offered" } }) },
      { id: 2, kind: "question", question: question({ reply: { status: "waiting" } }) },
    ];

    expect(findOpenPrompt(entries)).toBeNull();
  });

  it("keeps the latest question's prompt open across notes added after it", () => {
    const entries: Entry[] = [
      { id: 1, kind: "question", question: question({ reply: answered, doubt: { status: "offered" } }) },
      { id: 2, kind: "note", text: "I couldn't hear that clearly. Hold the phone closer and try again." },
      { id: 3, kind: "hearing", queued: false },
    ];

    expect(findOpenPrompt(entries)).toEqual({ kind: "post_doubt", entryId: 1, questionId: QUESTION_ID });
  });
});
