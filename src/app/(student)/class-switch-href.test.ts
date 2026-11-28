import { describe, expect, it } from "vitest";
import { classSwitchHref } from "./class-switch-href";

describe("classSwitchHref", () => {
  it("keeps the lectures section", () => {
    expect(classSwitchHref(["classes", "class-a"], "class-b")).toBe("/classes/class-b");
  });

  it("keeps the My doubts section", () => {
    expect(classSwitchHref(["classes", "class-a", "doubts"], "class-b")).toBe("/classes/class-b/doubts");
  });

  it("goes from an open lecture to the other class's lecture list", () => {
    expect(classSwitchHref(["classes", "class-a", "lectures", "lecture-1"], "class-b")).toBe("/classes/class-b");
  });
});
