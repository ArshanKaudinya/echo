import { describe, expect, it } from "vitest";
import { classSectionHref, teacherTabs } from "./teacher-tabs";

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

describe("classSectionHref", () => {
  it("keeps the record page when switching class", () => {
    expect(classSectionHref("c2", ["record"])).toBe("/teach/c2/record");
  });

  it("opens the other class's page from one of this class's lectures", () => {
    expect(classSectionHref("c2", ["lectures", "l9"])).toBe("/teach/c2");
  });

  it("opens the other class's page from the class page", () => {
    expect(classSectionHref("c2", [])).toBe("/teach/c2");
  });
});
