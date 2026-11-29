import { describe, expect, it } from "vitest";
import { JoinClassRequest } from "./classes";
import { SignInRequest } from "./session";
import { AskAboutLectureRequest, ClassDoubt, PracticeAttemptRequest } from "./student";
import { TeacherPracticeSummary } from "./teacher";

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

describe("ClassDoubt", () => {
  it("strips any author field so doubts stay anonymous", () => {
    const parsed = ClassDoubt.parse({
      id: "8b0f7a4e-2f0e-4b8e-9a51-0c6a3c5f7d21",
      text: "Why does pressure shift equilibrium?",
      answer: null,
      citedLine: null,
      voteCount: 3,
      votedByMe: false,
      postedByMe: true,
      cleared: false,
      createdAt: "2026-11-10T09:00:00.000Z",
      authorId: "c1d2e3f4-a5b6-4c7d-8e9f-0a1b2c3d4e5f",
    });
    expect(parsed).not.toHaveProperty("authorId");
    expect(parsed.postedByMe).toBe(true);
  });
});

describe("AskAboutLectureRequest", () => {
  it("trims the question and rejects one that is only spaces", () => {
    expect(AskAboutLectureRequest.parse({ requestId: "8b0f7a4e-2f0e-4b8e-9a51-0c6a3c5f7d21", heardText: "", text: "  Why green?  ", contextLineId: null }).text).toBe("Why green?");
    expect(AskAboutLectureRequest.safeParse({ requestId: "8b0f7a4e-2f0e-4b8e-9a51-0c6a3c5f7d21", heardText: "", text: "   ", contextLineId: null }).success).toBe(false);
  });
});

describe("TeacherPracticeSummary", () => {
  it("strips any student field so teachers see counts only", () => {
    const parsed = TeacherPracticeSummary.parse({
      practice: { question: "Will pressure change N2O4 ⇌ 2NO2?", answer: "Yes: fewer moles on the left." },
      triedCount: 2,
      gotItCount: 1,
      partlyCount: 1,
      notYetCount: 0,
      studentIds: ["c1d2e3f4-a5b6-4c7d-8e9f-0a1b2c3d4e5f"],
    });
    expect(parsed).not.toHaveProperty("studentIds");
  });
});

describe("PracticeAttemptRequest", () => {
  it("accepts a typed try or a self-assessment, and rejects an empty try", () => {
    expect(PracticeAttemptRequest.parse({ response: "  It shifts right  " })).toEqual({ response: "It shifts right" });
    expect(PracticeAttemptRequest.parse({ selfAssessment: "partly" })).toEqual({ selfAssessment: "partly" });
    expect(PracticeAttemptRequest.safeParse({ response: "   " }).success).toBe(false);
  });
});
