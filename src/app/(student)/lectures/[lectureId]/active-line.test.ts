import { describe, expect, it } from "vitest";
import { activeLineIndex } from "./active-line";

describe("activeLineIndex", () => {
  it("finds no line in an empty transcript", () => {
    expect(activeLineIndex([], 5_000)).toBeNull();
  });

  it("finds no line before the first line starts", () => {
    expect(activeLineIndex([2_000, 6_000, 9_000], 1_999)).toBeNull();
  });

  it("picks a line from the moment it starts", () => {
    expect(activeLineIndex([2_000, 6_000, 9_000], 6_000)).toBe(1);
  });

  it("keeps a line active until the next one starts", () => {
    expect(activeLineIndex([2_000, 6_000, 9_000], 8_999)).toBe(1);
  });

  it("keeps the last line active after it starts, even past the lecture's end", () => {
    expect(activeLineIndex([2_000, 6_000, 9_000], 600_000)).toBe(2);
  });

  it("picks the first line at position zero when it starts at zero", () => {
    expect(activeLineIndex([0, 4_000], 0)).toBe(0);
  });

  it("picks the later of two lines that start together", () => {
    expect(activeLineIndex([0, 4_000, 4_000, 7_000], 5_000)).toBe(2);
  });
});
