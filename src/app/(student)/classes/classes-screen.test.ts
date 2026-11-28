import { describe, expect, it } from "vitest";
import { classesScreenOf } from "./classes-screen";

describe("classesScreenOf", () => {
  it("opens the home screen at /classes", () => {
    expect(classesScreenOf("/classes")).toBe("home");
  });

  it("opens the home screen at /classes with a trailing slash", () => {
    expect(classesScreenOf("/classes/")).toBe("home");
  });

  it("opens the class page at /classes/[classId]", () => {
    expect(classesScreenOf("/classes/3f1c9a52-8a7e-4d0b-9a51-1c2e3d4f5a6b")).toBe("classPage");
  });

  it("opens the lecture at /classes/[classId]/lectures/[lectureId]", () => {
    expect(
      classesScreenOf("/classes/3f1c9a52-8a7e-4d0b-9a51-1c2e3d4f5a6b/lectures/7d2e4b61-0c3a-4f8e-b5d9-2a1b3c4d5e6f"),
    ).toBe("lecture");
  });

  it("opens My doubts at /classes/[classId]/doubts", () => {
    expect(classesScreenOf("/classes/3f1c9a52-8a7e-4d0b-9a51-1c2e3d4f5a6b/doubts")).toBe("doubts");
  });
});
