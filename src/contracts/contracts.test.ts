import { describe, expect, it } from "vitest";
import { JoinClassRequest } from "./classes";
import {
  AskAboutLectureRequest,
  ClassDoubt,
  PracticeAttemptRequest,
} from "./student";
import {
  PracticePutRequest,
  TeacherClassDoubt,
  TeacherPracticeSummary,
} from "./teacher";

describe("JoinClassRequest", () => {
  it("normalises a typed code to upper case", () => {
    expect(JoinClassRequest.parse({ code: " ab12cd " })).toEqual({
      code: "AB12CD",
    });
  });

  it("rejects codes that are not six letters or digits", () => {
    expect(JoinClassRequest.safeParse({ code: "AB12" }).success).toBe(false);
    expect(JoinClassRequest.safeParse({ code: "AB12C!" }).success).toBe(false);
  });
});

describe("ClassDoubt", () => {
  it("strips the author's private answer, so classmates never receive it", () => {
    const parsed = ClassDoubt.parse({
      id: "8b0f7a4e-2f0e-4b8e-9a51-0c6a3c5f7d21",
      text: "Why does pressure shift equilibrium?",
      answer: "PRIVATE-MARKER: an answer written for one student",
      citedLine: null,
      teacherReply: null,
      voteCount: 3,
      votedByMe: false,
      postedByMe: false,
      cleared: false,
      createdAt: "2026-11-10T09:00:00.000Z",
    });
    expect(parsed).not.toHaveProperty("answer");
  });

  it("strips any author field so doubts stay anonymous", () => {
    const parsed = ClassDoubt.parse({
      id: "8b0f7a4e-2f0e-4b8e-9a51-0c6a3c5f7d21",
      text: "Why does pressure shift equilibrium?",
      citedLine: null,
      teacherReply: null,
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
    expect(
      AskAboutLectureRequest.parse({
        requestId: "8b0f7a4e-2f0e-4b8e-9a51-0c6a3c5f7d21",
        heardText: "",
        text: "  Why green?  ",
        contextLineId: null,
        followUpOf: null,
      }).text,
    ).toBe("Why green?");
    expect(
      AskAboutLectureRequest.safeParse({
        requestId: "8b0f7a4e-2f0e-4b8e-9a51-0c6a3c5f7d21",
        heardText: "",
        text: "   ",
        contextLineId: null,
        followUpOf: null,
      }).success,
    ).toBe(false);
  });
});

describe("TeacherPracticeSummary", () => {
  it("strips any student field so teachers see counts only", () => {
    const parsed = TeacherPracticeSummary.parse({
      practice: {
        question: "Will pressure change N2O4 ⇌ 2NO2?",
        answer: "Yes: fewer moles on the left.",
      },
      revision: 1,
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
    expect(
      PracticeAttemptRequest.parse({
        revision: 2,
        response: "  It shifts right  ",
      }),
    ).toEqual({
      revision: 2,
      response: "It shifts right",
    });
    expect(
      PracticeAttemptRequest.parse({ revision: 2, selfAssessment: "partly" }),
    ).toEqual({
      revision: 2,
      selfAssessment: "partly",
    });
    expect(
      PracticeAttemptRequest.safeParse({ revision: 2, response: "   " })
        .success,
    ).toBe(false);
  });

  it("refuses a try that doesn't say which revision of the question it answers", () => {
    expect(
      PracticeAttemptRequest.safeParse({ response: "It shifts right" }).success,
    ).toBe(false);
  });
});

describe("PracticePutRequest", () => {
  it("needs the teacher to say whether an edit fixes the wording or sets a new question", () => {
    const practice = {
      question: "Will pressure change N2O4 ⇌ 2NO2?",
      answer: "Yes: fewer moles on the left.",
    };
    expect(PracticePutRequest.safeParse(practice).success).toBe(false);
    expect(
      PracticePutRequest.parse({ ...practice, change: "new_question" }).change,
    ).toBe("new_question");
  });
});

describe("Teacher doubt shapes", () => {
  it("strip any student field from a doubt the teacher sees", () => {
    const parsed = TeacherClassDoubt.parse({
      id: "8b0f7a4e-2f0e-4b8e-9a51-0c6a3c5f7d21",
      text: "Why does pressure shift equilibrium?",
      line: null,
      voteCount: 3,
      cleared: false,
      teacherReply: {
        text: "Count the moles on each side.",
        repliedAt: "2026-11-11T09:00:00.000Z",
      },
      createdAt: "2026-11-10T09:00:00.000Z",
      authorId: "c1d2e3f4-a5b6-4c7d-8e9f-0a1b2c3d4e5f",
      answer: "PRIVATE-MARKER",
    });
    expect(parsed).not.toHaveProperty("authorId");
    expect(parsed).not.toHaveProperty("answer");
  });
});
