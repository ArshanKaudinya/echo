import { describe, expect, it } from "vitest";
import type { LineRef } from "@/contracts/lines";
import type { ClassDoubt, MyQuestion } from "@/contracts/student";
import {
  selectedSubject,
  withOutcome,
  withoutCaughtUpOutcomes,
} from "./lecture-selection";

const LECTURE_ID = "00000000-0000-4000-8000-000000000001";

const chlorophyllLine: LineRef = {
  id: "00000000-0000-4000-8000-0000000000a1",
  startMs: 760_000,
  text: "Chlorophyll traps sunlight.",
};

function question(
  overrides: Partial<MyQuestion> & Pick<MyQuestion, "id">,
): MyQuestion {
  return {
    lectureId: LECTURE_ID,
    followUpOf: null,
    text: "Why do leaves need sunlight?",
    contextLine: null,
    citedLine: null,
    answer: "Sunlight is the energy that joins water and carbon dioxide.",
    abstainReason: "no_match",
    status: "answered",
    sharedWithClass: false,
    teacherReply: null,
    createdAt: "2026-11-10T09:00:00.000Z",
    ...overrides,
  };
}

function classDoubt(
  overrides: Partial<ClassDoubt> & Pick<ClassDoubt, "id">,
): ClassDoubt {
  return {
    text: "What is an autotroph?",
    teacherReply: null,
    citedLine: null,
    voteCount: 3,
    votedByMe: false,
    postedByMe: false,
    cleared: false,
    createdAt: "2026-11-10T09:00:00.000Z",
    ...overrides,
  };
}

describe("withOutcome", () => {
  it("uses the recorded outcome while the server copy is still answered", () => {
    const saved = question({
      id: "00000000-0000-4000-8000-0000000000b1",
      status: "answered",
    });
    const understood = question({
      id: "00000000-0000-4000-8000-0000000000b1",
      status: "resolved",
    });

    expect(withOutcome(saved, { [saved.id]: understood })).toBe(understood);
  });

  it("keeps the server copy once it has moved past answered", () => {
    const takenUp = question({
      id: "00000000-0000-4000-8000-0000000000b1",
      status: "cleared",
    });
    const unclear = question({
      id: "00000000-0000-4000-8000-0000000000b1",
      status: "unclear",
    });

    expect(withOutcome(takenUp, { [takenUp.id]: unclear })).toBe(takenUp);
  });

  it("uses the recorded copy once the student shared it, while the server copy is still private", () => {
    const privatelyUnclear = question({
      id: "00000000-0000-4000-8000-0000000000b1",
      status: "unclear",
      sharedWithClass: false,
    });
    const shared = question({
      id: "00000000-0000-4000-8000-0000000000b1",
      status: "unclear",
      sharedWithClass: true,
    });

    expect(
      withOutcome(privatelyUnclear, { [privatelyUnclear.id]: shared }),
    ).toBe(shared);
  });

  it("keeps the server copy when nothing was recorded for it", () => {
    const saved = question({ id: "00000000-0000-4000-8000-0000000000b1" });

    expect(withOutcome(saved, {})).toBe(saved);
  });
});

describe("withoutCaughtUpOutcomes", () => {
  it("drops a recorded share once the server shows it shared, so a later removal reads as private", () => {
    const shared = question({
      id: "00000000-0000-4000-8000-0000000000b1",
      status: "unclear",
      sharedWithClass: true,
    });
    const caughtUp = withoutCaughtUpOutcomes({ [shared.id]: shared }, [shared]);
    const removed = question({
      id: shared.id,
      status: "unclear",
      sharedWithClass: false,
    });

    expect(caughtUp).toEqual({});
    expect(withOutcome(removed, caughtUp)).toBe(removed);
  });

  it("keeps a recorded outcome the server hasn't caught up with yet", () => {
    const saved = question({
      id: "00000000-0000-4000-8000-0000000000b1",
      status: "answered",
    });
    const understood = question({ id: saved.id, status: "resolved" });
    const recorded = { [saved.id]: understood };

    expect(withoutCaughtUpOutcomes(recorded, [saved])).toBe(recorded);
  });
});

describe("selectedSubject", () => {
  it("is null with no selection", () => {
    const subject = selectedSubject(null, {
      active: null,
      myQuestions: [],
      classDoubts: [],
      outcomes: {},
    });

    expect(subject).toBeNull();
  });

  it("shows the loader while the asked question is being answered", () => {
    const subject = selectedSubject(
      { kind: "ask" },
      {
        active: {
          status: "loading",
          text: "Why green?",
          contextLine: chlorophyllLine,
        },
        myQuestions: [],
        classDoubts: [],
        outcomes: {},
      },
    );

    expect(subject).toEqual({
      kind: "mine-loading",
      text: "Why green?",
      contextLine: chlorophyllLine,
    });
  });

  it("shows the failure message when the ask failed", () => {
    const subject = selectedSubject(
      { kind: "ask" },
      {
        active: {
          status: "failed",
          text: "Why green?",
          contextLine: null,
          heardText: "",
          message: "You're offline.",
        },
        myQuestions: [],
        classDoubts: [],
        outcomes: {},
      },
    );

    expect(subject).toEqual({
      kind: "mine-failed",
      text: "Why green?",
      contextLine: null,
      message: "You're offline.",
    });
  });

  it("shows the flow's answer before the refreshed server copy arrives", () => {
    const answered = question({
      id: "00000000-0000-4000-8000-0000000000b1",
      answer: "From the flow.",
    });

    const subject = selectedSubject(
      { kind: "ask" },
      {
        active: { status: "answered", question: answered },
        myQuestions: [],
        classDoubts: [],
        outcomes: {},
      },
    );

    expect(subject).toEqual({
      kind: "mine",
      thread: { root: answered, followUps: [] },
    });
  });

  it("prefers the server copy of the asked question once it arrives", () => {
    const fromFlow = question({
      id: "00000000-0000-4000-8000-0000000000b1",
      status: "answered",
    });
    const fromServer = question({
      id: "00000000-0000-4000-8000-0000000000b1",
      status: "cleared",
    });

    const subject = selectedSubject(
      { kind: "ask" },
      {
        active: { status: "answered", question: fromFlow },
        myQuestions: [fromServer],
        classDoubts: [],
        outcomes: {},
      },
    );

    expect(subject).toEqual({
      kind: "mine",
      thread: { root: fromServer, followUps: [] },
    });
  });

  it("applies a recorded outcome to the asked question before the server copy arrives", () => {
    const fromFlow = question({
      id: "00000000-0000-4000-8000-0000000000b1",
      status: "answered",
    });
    const understood = question({
      id: "00000000-0000-4000-8000-0000000000b1",
      status: "resolved",
    });

    const subject = selectedSubject(
      { kind: "ask" },
      {
        active: { status: "answered", question: fromFlow },
        myQuestions: [],
        classDoubts: [],
        outcomes: { [understood.id]: understood },
      },
    );

    expect(subject).toEqual({
      kind: "mine",
      thread: { root: understood, followUps: [] },
    });
  });

  it("shows a just-answered simpler explanation under the question it follows", () => {
    const why = question({
      id: "00000000-0000-4000-8000-0000000000b1",
      status: "unclear",
    });
    const simpler = question({
      id: "00000000-0000-4000-8000-0000000000b3",
      followUpOf: why.id,
      text: "Explain this more simply: Why do leaves need sunlight?",
      createdAt: "2026-11-10T09:05:00.000Z",
    });

    const subject = selectedSubject(
      { kind: "ask" },
      {
        active: { status: "answered", question: simpler },
        myQuestions: [why],
        classDoubts: [],
        outcomes: {},
      },
    );

    expect(subject).toEqual({
      kind: "mine",
      thread: { root: why, followUps: [simpler] },
    });
  });

  it("is null for an ask selection when the flow has nothing", () => {
    const subject = selectedSubject(
      { kind: "ask" },
      { active: null, myQuestions: [], classDoubts: [], outcomes: {} },
    );

    expect(subject).toBeNull();
  });

  it("shows one of the student's questions with its recorded outcome", () => {
    const saved = question({
      id: "00000000-0000-4000-8000-0000000000b2",
      status: "answered",
    });
    const unclear = question({
      id: "00000000-0000-4000-8000-0000000000b2",
      status: "unclear",
    });

    const subject = selectedSubject(
      { kind: "mine", id: saved.id },
      {
        active: null,
        myQuestions: [saved],
        classDoubts: [],
        outcomes: { [unclear.id]: unclear },
      },
    );

    expect(subject).toEqual({
      kind: "mine",
      thread: { root: unclear, followUps: [] },
    });
  });

  it("is null when the selected question is not on this lecture", () => {
    const subject = selectedSubject(
      { kind: "mine", id: "00000000-0000-4000-8000-0000000000b9" },
      {
        active: null,
        myQuestions: [question({ id: "00000000-0000-4000-8000-0000000000b2" })],
        classDoubts: [],
        outcomes: {},
      },
    );

    expect(subject).toBeNull();
  });

  it("shows the selected classmate doubt", () => {
    const doubt = classDoubt({ id: "00000000-0000-4000-8000-0000000000c1" });

    const subject = selectedSubject(
      { kind: "classmate", id: doubt.id },
      { active: null, myQuestions: [], classDoubts: [doubt], outcomes: {} },
    );

    expect(subject).toEqual({ kind: "classmate", doubt });
  });

  it("is null when the selected classmate doubt is gone", () => {
    const subject = selectedSubject(
      { kind: "classmate", id: "00000000-0000-4000-8000-0000000000c9" },
      {
        active: null,
        myQuestions: [],
        classDoubts: [
          classDoubt({ id: "00000000-0000-4000-8000-0000000000c1" }),
        ],
        outcomes: {},
      },
    );

    expect(subject).toBeNull();
  });
});
