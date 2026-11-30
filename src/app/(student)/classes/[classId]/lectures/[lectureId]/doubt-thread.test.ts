import { describe, expect, it } from "vitest";
import type { MyQuestion } from "@/contracts/student";
import { latestOf, threadOf, threadRoots, threadStanding } from "./doubt-thread";

const LECTURE_ID = "4a2b1c3d-0000-4000-8000-000000000001";
const WHY_ID = "0d6c1c1e-5b8f-4a55-9f0b-000000000001";
const SIMPLER_ID = "0d6c1c1e-5b8f-4a55-9f0b-000000000002";
const SIMPLEST_ID = "0d6c1c1e-5b8f-4a55-9f0b-000000000003";
const STOMATA_ID = "0d6c1c1e-5b8f-4a55-9f0b-000000000004";

function question(id: string, followUpOf: string | null, createdAt: string, overrides: Partial<MyQuestion> = {}): MyQuestion {
  return {
    id,
    lectureId: LECTURE_ID,
    followUpOf,
    text: `Question ${id}`,
    contextLine: null,
    citedLine: null,
    answer: "An answer.",
    abstainReason: "no_match",
    status: "answered",
    sharedWithClass: false,
    teacherReply: null,
    createdAt,
    ...overrides,
  };
}

const why = question(WHY_ID, null, "2026-11-10T10:00:00.000Z", { status: "unclear" });
const simpler = question(SIMPLER_ID, WHY_ID, "2026-11-10T10:02:00.000Z", { status: "unclear" });
const simplest = question(SIMPLEST_ID, SIMPLER_ID, "2026-11-10T10:04:00.000Z");
const stomata = question(STOMATA_ID, null, "2026-11-10T10:05:00.000Z");
const newestFirst = [stomata, simplest, simpler, why];

describe("threadOf", () => {
  it("gathers a question's simpler explanations under it, oldest first", () => {
    expect(threadOf(why, newestFirst)).toEqual({ root: why, followUps: [simpler, simplest] });
  });

  it("finds the same thread from a follow-up", () => {
    expect(threadOf(simplest, newestFirst)).toEqual({ root: why, followUps: [simpler, simplest] });
  });

  it("includes a just-answered follow-up the list doesn't have yet", () => {
    expect(threadOf(simplest, [stomata, simpler, why])).toEqual({ root: why, followUps: [simpler, simplest] });
  });

  it("starts a thread at a follow-up whose parent is gone", () => {
    expect(threadOf(simpler, [stomata, simpler])).toEqual({ root: simpler, followUps: [] });
  });
});

describe("threadRoots", () => {
  it("lists each thread once, by its first question, in the list's order", () => {
    expect(threadRoots(newestFirst)).toEqual([stomata, why]);
  });
});

describe("latestOf", () => {
  it("is the newest follow-up, or the question itself without one", () => {
    expect(latestOf(threadOf(why, newestFirst))).toBe(simplest);
    expect(latestOf(threadOf(stomata, newestFirst))).toBe(stomata);
  });
});

describe("threadStanding", () => {
  it("follows the newest answer", () => {
    expect(threadStanding({ root: why, followUps: [simpler, simplest] })).toBe("answered");
  });

  it("stays in class doubts when the first question was shared", () => {
    const shared = { ...why, sharedWithClass: true };

    expect(threadStanding({ root: shared, followUps: [simpler, simplest] })).toBe("inClassDoubts");
  });
});
