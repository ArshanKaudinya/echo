import { describe, expect, it } from "vitest";
import type { StudentLectureSummary } from "@/contracts/student";
import { continueAction, continueCandidate, lectureProgress } from "./lecture-progress";

function lecture(id: string, positionMs: number | null, durationMs = 1_000_000): StudentLectureSummary {
  return {
    id,
    classId: "class-1",
    title: `Lecture ${id}`,
    className: "Class 7-B",
    subject: "Science",
    teacherName: "Ms. Verma",
    publishedAt: "2026-11-20T04:00:00.000Z",
    durationMs,
    positionMs,
    listenedMs: 0,
  };
}

describe("lectureProgress", () => {
  it("is new until the student first opens the lecture", () => {
    expect(lectureProgress({ positionMs: null, durationMs: 1_000_000 })).toBe("new");
  });

  it("is opened when the lecture was opened but nothing was played", () => {
    expect(lectureProgress({ positionMs: 0, durationMs: 1_000_000 })).toBe("opened");
  });

  it("is partly played below 90% of the duration", () => {
    expect(lectureProgress({ positionMs: 1, durationMs: 1_000_000 })).toBe("partlyPlayed");
    expect(lectureProgress({ positionMs: 899_999, durationMs: 1_000_000 })).toBe("partlyPlayed");
  });

  it("is done from 90% of the duration", () => {
    expect(lectureProgress({ positionMs: 900_000, durationMs: 1_000_000 })).toBe("done");
    expect(lectureProgress({ positionMs: 1_000_000, durationMs: 1_000_000 })).toBe("done");
  });
});

describe("continueCandidate", () => {
  it("picks the newest partly played lecture", () => {
    const lectures = [lecture("new", null), lecture("done", 950_000), lecture("half", 500_000), lecture("older-half", 300_000)];

    expect(continueCandidate(lectures)?.id).toBe("half");
  });

  it("falls back to the newest unfinished lecture when none is partly played", () => {
    const lectures = [lecture("newest", null), lecture("done", 950_000), lecture("opened", 0)];

    expect(continueCandidate(lectures)?.id).toBe("newest");
  });

  it("skips finished lectures when falling back", () => {
    const lectures = [lecture("done", 950_000), lecture("opened", 0), lecture("new", null)];

    expect(continueCandidate(lectures)?.id).toBe("opened");
  });

  it("is null when every lecture is finished", () => {
    const lectures = [lecture("done", 950_000), lecture("also-done", 1_000_000)];

    expect(continueCandidate(lectures)).toBeNull();
  });

  it("is null with no lectures", () => {
    expect(continueCandidate([])).toBeNull();
  });
});

describe("continueAction", () => {
  it("starts a lecture never opened", () => {
    expect(continueAction({ positionMs: null, durationMs: 1_000_000 })).toBe("start");
  });

  it("starts a lecture opened but played from 0", () => {
    expect(continueAction({ positionMs: 0, durationMs: 1_000_000 })).toBe("start");
  });

  it("resumes a partly played lecture", () => {
    expect(continueAction({ positionMs: 420_000, durationMs: 1_000_000 })).toBe("resume");
  });
});
