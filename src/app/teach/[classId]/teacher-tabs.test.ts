import { describe, expect, it } from "vitest";
import { teacherTabs } from "./teacher-tabs";

const labels = { lectures: "Lectures", record: "Record" };

describe("teacherTabs", () => {
  it("marks Lectures active on the class home", () => {
    expect(teacherTabs("c1", [], labels)).toEqual([
      { href: "/teach/c1", label: "Lectures", active: true },
      { href: "/teach/c1/record", label: "Record", active: false },
    ]);
  });

  it("keeps Lectures active on one of the class's lectures", () => {
    expect(teacherTabs("c1", ["lectures", "l9"], labels)).toEqual([
      { href: "/teach/c1", label: "Lectures", active: true },
      { href: "/teach/c1/record", label: "Record", active: false },
    ]);
  });

  it("marks Record active on the record page", () => {
    expect(teacherTabs("c1", ["record"], labels)).toEqual([
      { href: "/teach/c1", label: "Lectures", active: false },
      { href: "/teach/c1/record", label: "Record", active: true },
    ]);
  });
});
