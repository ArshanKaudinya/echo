import { describe, expect, it } from "vitest";
import { speechLanguageHints } from "./speech-language-hints";

describe("speechLanguageHints", () => {
  it("hints Hindi for a student who wants answers in Hindi", () => {
    expect(speechLanguageHints("hi")).toEqual(["hi"]);
  });

  it("hints Hindi for a student who wants answers in Hinglish", () => {
    expect(speechLanguageHints("hinglish")).toEqual(["hi"]);
  });

  it("sends no hint for a student who wants answers in English", () => {
    expect(speechLanguageHints("en")).toEqual([]);
  });
});
