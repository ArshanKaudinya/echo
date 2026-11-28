import { describe, expect, it } from "vitest";
import { teachScreenOf } from "./teach-screen";

describe("teachScreenOf", () => {
  it("opens the home screen at /teach", () => {
    expect(teachScreenOf("/teach")).toBe("home");
  });

  it("opens class creation at /teach/new", () => {
    expect(teachScreenOf("/teach/new")).toBe("newClass");
  });

  it("opens the class page at /teach/[classId]", () => {
    expect(teachScreenOf("/teach/3f1c9a52-8a7e-4d0b-9a51-1c2e3d4f5a6b")).toBe("classPage");
  });

  it("opens the lecture at /teach/[classId]/lectures/[lectureId]", () => {
    expect(
      teachScreenOf("/teach/3f1c9a52-8a7e-4d0b-9a51-1c2e3d4f5a6b/lectures/7d2e4b61-0c3a-4f8e-b5d9-2a1b3c4d5e6f"),
    ).toBe("lecture");
  });

  it("opens the recorder at /teach/[classId]/record", () => {
    expect(teachScreenOf("/teach/3f1c9a52-8a7e-4d0b-9a51-1c2e3d4f5a6b/record")).toBe("record");
  });
});
