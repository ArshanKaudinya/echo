import { describe, expect, it } from "vitest";
import { classSectionHref } from "./class-section-href";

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
