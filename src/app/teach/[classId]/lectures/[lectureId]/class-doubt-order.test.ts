import { describe, expect, it } from "vitest";
import type { TeacherClassDoubt } from "@/contracts/teacher";
import { isNewDoubt, needsReply, sortClassDoubts } from "./class-doubt-order";

const reply = { text: "Sunlight gives the energy.", repliedAt: "2026-11-21T10:00:00.000Z" };

function doubt(id: string, voteCount: number, state: "open" | "discussed" | "replied"): TeacherClassDoubt {
  return {
    id,
    text: `Doubt ${id}`,
    line: null,
    voteCount,
    cleared: state === "discussed",
    teacherReply: state === "replied" ? reply : null,
    createdAt: "2026-11-20T10:00:00.000Z",
  };
}

describe("needsReply", () => {
  it("is true only for a doubt neither replied to nor discussed", () => {
    expect(needsReply({ cleared: false, teacherReply: null })).toBe(true);
    expect(needsReply({ cleared: true, teacherReply: null })).toBe(false);
    expect(needsReply({ cleared: false, teacherReply: reply })).toBe(false);
  });
});

describe("sortClassDoubts", () => {
  it("puts doubts that need a reply first, then the most voted", () => {
    const sorted = sortClassDoubts([
      doubt("a", 9, "discussed"),
      doubt("b", 2, "open"),
      doubt("c", 5, "open"),
      doubt("d", 12, "replied"),
      doubt("e", 1, "discussed"),
    ]);
    expect(sorted.map((item) => item.id)).toEqual(["c", "b", "d", "a", "e"]);
  });

  it("keeps the incoming order between doubts with equal votes", () => {
    const sorted = sortClassDoubts([doubt("first", 3, "open"), doubt("second", 3, "open")]);
    expect(sorted.map((item) => item.id)).toEqual(["first", "second"]);
  });
});

describe("isNewDoubt", () => {
  it("calls a doubt from the last 24 hours new", () => {
    const recent = { ...doubt("a", 1, "open"), createdAt: "2026-11-27T10:00:00.000Z" };
    expect(isNewDoubt(recent, Date.parse("2026-11-28T09:59:59.000Z"))).toBe(true);
  });

  it("stops calling a doubt new once it is 24 hours old", () => {
    const dayOld = { ...doubt("a", 1, "open"), createdAt: "2026-11-27T10:00:00.000Z" };
    expect(isNewDoubt(dayOld, Date.parse("2026-11-28T10:00:00.000Z"))).toBe(false);
  });
});
