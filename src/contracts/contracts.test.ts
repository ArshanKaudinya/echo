import { describe, expect, it } from "vitest";
import { JoinClassRequest } from "./classes";
import { Doubt } from "./doubts";
import { AskQuestionRequest, AskQuestionResponse } from "./questions";
import { SignInRequest } from "./session";

const segmentId = "8b0f7a4e-2f0e-4b8e-9a51-0c6a3c5f7d21";
const lectureId = "c1d2e3f4-a5b6-4c7d-8e9f-0a1b2c3d4e5f";

function reference() {
  return {
    segmentId,
    lectureId,
    lectureTopic: "Le Chatelier's Principle",
    lectureStartedAt: "2026-11-10T09:00:00.000Z",
    startMs: 1_420_000,
    audioUrl: "/api/audio/lectures/x/0.webm",
  };
}

describe("JoinClassRequest", () => {
  it("normalises a typed code to upper case", () => {
    expect(JoinClassRequest.parse({ code: " ab12cd " })).toEqual({ code: "AB12CD" });
  });

  it("rejects codes that are not six letters or digits", () => {
    expect(JoinClassRequest.safeParse({ code: "AB12" }).success).toBe(false);
    expect(JoinClassRequest.safeParse({ code: "AB12C!" }).success).toBe(false);
  });
});

describe("SignInRequest", () => {
  it("rejects an empty name and unknown roles", () => {
    expect(SignInRequest.safeParse({ name: "   ", role: "student" }).success).toBe(false);
    expect(SignInRequest.safeParse({ name: "Riya", role: "parent" }).success).toBe(false);
  });
});

describe("AskQuestionResponse", () => {
  it("accepts an answer from class with up to two references", () => {
    const body = {
      questionId: segmentId,
      answer: {
        kind: "from_class",
        text: "It shifts to fewer gas moles.",
        references: [reference(), reference()],
        checkedByTeacher: false,
      },
    };
    expect(AskQuestionResponse.safeParse(body).success).toBe(true);
  });

  it("accepts an answer taken only from a teacher's corrected answer", () => {
    const body = { questionId: segmentId, answer: { kind: "from_teacher", text: "Fewer gas moles win." } };
    expect(AskQuestionResponse.safeParse(body).success).toBe(true);
  });

  it("rejects an answer from class with three references", () => {
    const body = {
      questionId: segmentId,
      answer: {
        kind: "from_class",
        text: "…",
        references: [reference(), reference(), reference()],
        checkedByTeacher: false,
      },
    };
    expect(AskQuestionResponse.safeParse(body).success).toBe(false);
  });
});

describe("Doubt", () => {
  it("strips any author field so doubts stay anonymous", () => {
    const parsed = Doubt.parse({
      id: segmentId,
      text: "Why does pressure shift equilibrium?",
      meTooCount: 3,
      meTooByMe: false,
      postedByMe: true,
      createdAt: "2026-11-10T09:00:00.000Z",
      authorId: lectureId,
    });
    expect(parsed).not.toHaveProperty("authorId");
    expect(parsed.postedByMe).toBe(true);
  });
});

describe("AskQuestionRequest", () => {
  it("drops fields the contract no longer has, such as a reply language", () => {
    const parsed = AskQuestionRequest.parse({
      heardText: "",
      finalText: "Why does pressure shift equilibrium?",
      parentQuestionId: null,
      followUp: null,
      replyLanguage: "hi",
    });
    expect(parsed).not.toHaveProperty("replyLanguage");
  });
});
