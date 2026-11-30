import { describe, expect, it } from "vitest";
import type { ClassSummary } from "@/contracts/classes";
import type { StudentLectureSummary } from "@/contracts/student";
import { buildClassCards } from "./class-cards";

const science: ClassSummary = { id: "science", name: "Class 7-B", subject: "Science", code: "ABCDEF", teacherName: "Ms. Verma" };
const maths: ClassSummary = { id: "maths", name: "Class 7-B Maths", subject: null, code: "GHJKLM", teacherName: "Mr. Rao" };

function lecture(id: string, classId: string, positionMs: number | null): StudentLectureSummary {
  return {
    id,
    classId,
    title: `Lecture ${id}`,
    className: "Class 7-B",
    subject: "Science",
    teacherName: "Ms. Verma",
    publishedAt: "2026-11-20T04:00:00.000Z",
    durationMs: 1_000_000,
    positionMs,
    listenedMs: positionMs ?? 0,
  };
}

describe("buildClassCards", () => {
  it("counts each class's lectures and new lectures, and picks its continue candidate", () => {
    const lectures = [
      lecture("s-new", "science", null),
      lecture("m-half", "maths", 400_000),
      lecture("s-half", "science", 300_000),
      lecture("s-done", "science", 990_000),
    ];

    const cards = buildClassCards([science, maths], lectures);

    expect(cards).toEqual([
      {
        classInfo: { id: "science", name: "Class 7-B", subject: "Science", teacherName: "Ms. Verma" },
        lectureCount: 3,
        newCount: 1,
        candidate: lectures[2],
      },
      {
        classInfo: { id: "maths", name: "Class 7-B Maths", subject: null, teacherName: "Mr. Rao" },
        lectureCount: 1,
        newCount: 0,
        candidate: lectures[1],
      },
    ]);
  });

  it("leaves the class code out of the card", () => {
    const [card] = buildClassCards([science], []);

    expect(card?.classInfo).not.toHaveProperty("code");
  });

  it("gives a class with no lectures zero counts and no candidate", () => {
    expect(buildClassCards([maths], [])).toEqual([
      {
        classInfo: { id: "maths", name: "Class 7-B Maths", subject: null, teacherName: "Mr. Rao" },
        lectureCount: 0,
        newCount: 0,
        candidate: null,
      },
    ]);
  });
});
