import { describe, expect, it } from "vitest";
import { CLASS_CODE_PATTERN } from "@/contracts/enums";
import { CLASS_CODE_ALPHABET, generateClassCode } from "./class-code";

describe("generateClassCode", () => {
  it("maps each random byte onto the alphabet", () => {
    const bytes = new Uint8Array([0, 1, 31, 32, 255, 8]);

    expect(generateClassCode(() => bytes)).toBe("AB9A9J");
  });

  it("matches the class code pattern", () => {
    for (let run = 0; run < 200; run++) {
      expect(generateClassCode()).toMatch(CLASS_CODE_PATTERN);
    }
  });

  it("never uses look-alike characters", () => {
    expect(CLASS_CODE_ALPHABET).not.toMatch(/[0O1I]/);
    expect(new Set(CLASS_CODE_ALPHABET).size).toBe(32);
  });
});
