import { describe, expect, it } from "vitest";
import { typeaheadMatch } from "./use-listbox";

describe("typeaheadMatch", () => {
  it("finds the first option starting with the query, ignoring case", () => {
    expect(typeaheadMatch(["Maths", "Science", "Social science"], "s", -1)).toBe(1);
  });

  it("cycles to the next option with the same first letter when one letter is repeated", () => {
    expect(typeaheadMatch(["Maths", "Science", "Social science"], "s", 1)).toBe(2);
    expect(typeaheadMatch(["Maths", "Science", "Social science"], "ss", 1)).toBe(2);
    expect(typeaheadMatch(["Maths", "Science", "Social science"], "s", 2)).toBe(1);
  });

  it("keeps matching from the active option as a longer query is typed", () => {
    expect(typeaheadMatch(["Maths", "Science", "Social science"], "sc", 1)).toBe(1);
    expect(typeaheadMatch(["Maths", "Science", "Social science"], "so", 1)).toBe(2);
  });

  it("matches across spaces in labels", () => {
    expect(typeaheadMatch(["Class 7-A · Science", "Class 7-B · Science"], "class 7-b", 0)).toBe(1);
  });

  it("returns -1 when nothing matches or the query is empty", () => {
    expect(typeaheadMatch(["Maths", "Science"], "z", 0)).toBe(-1);
    expect(typeaheadMatch(["Maths", "Science"], "", 0)).toBe(-1);
    expect(typeaheadMatch([], "m", -1)).toBe(-1);
  });
});
