import { describe, expect, it } from "vitest";
import type { StudentLectureSummary } from "@/contracts/student";
import { groupLecturesByWeek } from "./lecture-groups";

function lecture(id: string, publishedAt: string): StudentLectureSummary {
  return {
    id,
    classId: "class-1",
    title: `Lecture ${id}`,
    className: "Class 7-B",
    subject: "Science",
    teacherName: "Ms. Verma",
    publishedAt,
    durationMs: 2_400_000,
    positionMs: null,
    listenedMs: 0,
  };
}

function groupedIds(lectures: StudentLectureSummary[], now: string) {
  return groupLecturesByWeek(lectures, new Date(now)).map((group) => ({
    key: group.key,
    ids: group.lectures.map((item) => item.id),
  }));
}

describe("groupLecturesByWeek", () => {
  it("puts lectures from the last seven days in this week, the seven before in last week, and older ones in earlier", () => {
    const lectures = [
      lecture("today", "2026-11-28T04:00:00.000Z"),
      lecture("six-days", "2026-11-22T04:00:00.000Z"),
      lecture("seven-days", "2026-11-21T04:00:00.000Z"),
      lecture("thirteen-days", "2026-11-15T04:00:00.000Z"),
      lecture("fourteen-days", "2026-11-14T04:00:00.000Z"),
    ];

    expect(groupedIds(lectures, "2026-11-28T10:00:00.000Z")).toEqual([
      { key: "thisWeek", ids: ["today", "six-days"] },
      { key: "lastWeek", ids: ["seven-days", "thirteen-days"] },
      { key: "earlier", ids: ["fourteen-days"] },
    ]);
  });

  it("counts days on the India calendar, not in UTC", () => {
    const publishedJustAfterMidnightIndia = lecture("night", "2026-11-21T19:00:00.000Z");

    expect(groupedIds([publishedJustAfterMidnightIndia], "2026-11-28T10:00:00.000Z")).toEqual([
      { key: "thisWeek", ids: ["night"] },
    ]);
    expect(groupedIds([publishedJustAfterMidnightIndia], "2026-11-28T19:00:00.000Z")).toEqual([
      { key: "lastWeek", ids: ["night"] },
    ]);
  });

  it("leaves out groups with no lectures", () => {
    const lectures = [lecture("old", "2026-09-01T04:00:00.000Z")];

    expect(groupedIds(lectures, "2026-11-28T10:00:00.000Z")).toEqual([{ key: "earlier", ids: ["old"] }]);
  });

  it("returns no groups for no lectures", () => {
    expect(groupedIds([], "2026-11-28T10:00:00.000Z")).toEqual([]);
  });
});
