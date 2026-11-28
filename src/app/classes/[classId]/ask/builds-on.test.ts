import { describe, expect, it } from "vitest";
import type { AnswerReference } from "@/contracts/questions";
import { arrangeReferences } from "./builds-on";

function reference(segmentId: string, lectureId: string, lectureStartedAt: string): AnswerReference {
  return {
    segmentId,
    lectureId,
    lectureTopic: "Chemical equilibrium",
    lectureStartedAt,
    startMs: 0,
    audioUrl: `/api/audio/lectures/${lectureId}/${segmentId}.webm`,
  };
}

describe("arrangeReferences", () => {
  it("names the earlier class when the second reference comes from an earlier day", () => {
    const today = reference("s1", "lecture-today", "2026-11-28T04:30:00.000Z");
    const earlier = reference("s2", "lecture-earlier", "2026-10-29T04:30:00.000Z");

    expect(arrangeReferences([today, earlier])).toEqual({
      references: [today, earlier],
      buildsOnLine: "This builds on the 29 October class.",
    });
  });

  it("puts the later class first when the model cited the earlier class first", () => {
    const earlier = reference("s1", "lecture-earlier", "2026-10-29T04:30:00.000Z");
    const today = reference("s2", "lecture-today", "2026-11-28T04:30:00.000Z");

    expect(arrangeReferences([earlier, today])).toEqual({
      references: [today, earlier],
      buildsOnLine: "This builds on the 29 October class.",
    });
  });

  it("dates the class in India time", () => {
    const today = reference("s1", "lecture-today", "2026-11-28T04:30:00.000Z");
    const lateEvening = reference("s2", "lecture-earlier", "2026-10-28T19:00:00.000Z");

    expect(arrangeReferences([today, lateEvening]).buildsOnLine).toBe("This builds on the 29 October class.");
  });

  it("says nothing when both references come from the same lecture", () => {
    const first = reference("s1", "lecture-today", "2026-11-28T04:30:00.000Z");
    const second = reference("s2", "lecture-today", "2026-11-28T04:30:00.000Z");

    expect(arrangeReferences([first, second])).toEqual({ references: [first, second], buildsOnLine: null });
  });

  it("says nothing when two lectures happened on the same day", () => {
    const morning = reference("s1", "lecture-morning", "2026-11-28T04:30:00.000Z");
    const afternoon = reference("s2", "lecture-afternoon", "2026-11-28T09:30:00.000Z");

    expect(arrangeReferences([morning, afternoon])).toEqual({ references: [morning, afternoon], buildsOnLine: null });
  });

  it("says nothing for a single reference", () => {
    const only = reference("s1", "lecture-today", "2026-11-28T04:30:00.000Z");

    expect(arrangeReferences([only])).toEqual({ references: [only], buildsOnLine: null });
  });
});
