import { describe, expect, it } from "vitest";
import type { TeacherClassDoubt } from "@/contracts/teacher";
import { isNewDoubt, sortClassDoubts } from "./class-doubt-order";

function doubt(id: string, voteCount: number, cleared: boolean): TeacherClassDoubt {
  return { id, text: `Doubt ${id}`, line: null, voteCount, cleared, teacherReply: null, createdAt: "2026-11-20T10:00:00.000Z" };
}

describe("sortClassDoubts", () => {
  it("puts doubts not yet taken up first, then the most voted", () => {
    const sorted = sortClassDoubts([doubt("a", 9, true), doubt("b", 2, false), doubt("c", 5, false), doubt("d", 1, true)]);
    expect(sorted.map((item) => item.id)).toEqual(["c", "b", "a", "d"]);
  });

  it("keeps the incoming order between doubts with equal votes", () => {
    const sorted = sortClassDoubts([doubt("first", 3, false), doubt("second", 3, false)]);
    expect(sorted.map((item) => item.id)).toEqual(["first", "second"]);
  });
});

describe("isNewDoubt", () => {
  it("calls a doubt from the last 24 hours new", () => {
    const recent = { ...doubt("a", 1, false), createdAt: "2026-11-27T10:00:00.000Z" };
    expect(isNewDoubt(recent, Date.parse("2026-11-28T09:59:59.000Z"))).toBe(true);
  });

  it("stops calling a doubt new once it is 24 hours old", () => {
    const dayOld = { ...doubt("a", 1, false), createdAt: "2026-11-27T10:00:00.000Z" };
    expect(isNewDoubt(dayOld, Date.parse("2026-11-28T10:00:00.000Z"))).toBe(false);
  });
});
