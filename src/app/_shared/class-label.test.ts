import { describe, expect, it } from "vitest";
import { classLabel } from "./class-label";

describe("classLabel", () => {
  it("puts the subject before the class name", () => {
    expect(classLabel({ name: "Class 7-B", subject: "Science" })).toBe("Science · Class 7-B");
  });

  it("is the class name alone when the class has no subject", () => {
    expect(classLabel({ name: "Class 7-B", subject: null })).toBe("Class 7-B");
  });
});
