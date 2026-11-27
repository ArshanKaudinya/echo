import { describe, expect, it } from "vitest";
import { countWords, isHeardClearly } from "./question-text";

describe("countWords", () => {
  it("counts words separated by any whitespace", () => {
    expect(countWords("  What is\tequilibrium\n ")).toBe(3);
  });

  it("counts Devanagari words", () => {
    expect(countWords("दबाव बढ़ने पर क्या होता है")).toBe(6);
  });

  it("counts nothing in blank text", () => {
    expect(countWords("   ")).toBe(0);
  });
});

describe("isHeardClearly", () => {
  it("needs at least three words", () => {
    expect(isHeardClearly("equilibrium kya")).toBe(false);
    expect(isHeardClearly("equilibrium kya hai")).toBe(true);
  });
});
