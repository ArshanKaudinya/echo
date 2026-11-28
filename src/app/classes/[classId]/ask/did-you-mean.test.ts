import { describe, expect, it } from "vitest";
import { spokenCandidate, withCandidate } from "./did-you-mean";

describe("withCandidate", () => {
  it("replaces the ambiguous words with the chosen term", () => {
    const ambiguity = { heard: "lee chat lay", candidates: ["Le Chatelier", "Leclanche cell"] };

    expect(withCandidate("What is lee chat lay principle?", ambiguity, "Le Chatelier")).toBe(
      "What is Le Chatelier principle?",
    );
  });

  it("replaces only the first occurrence and keeps special characters in the term literal", () => {
    const ambiguity = { heard: "pee h", candidates: ["pH", "p$ value"] };

    expect(withCandidate("pee h and pee h again", ambiguity, "p$ value")).toBe("p$ value and pee h again");
  });

  it("leaves the question as it is when the ambiguous words are gone", () => {
    const ambiguity = { heard: "lee chat lay", candidates: ["Le Chatelier", "Leclanche cell"] };

    expect(withCandidate("What is equilibrium?", ambiguity, "Le Chatelier")).toBe("What is equilibrium?");
  });
});

describe("spokenCandidate", () => {
  const candidates = ["Le Chatelier", "Leclanche cell"];

  it.each([
    ["Le Chatelier", "Le Chatelier"],
    ["le chatelier.", "Le Chatelier"],
    ["Le Chatelier wala", "Le Chatelier"],
    ["The Leclanche cell", "Leclanche cell"],
  ])("hears %j as %j", (spoken, expected) => {
    expect(spokenCandidate(spoken, candidates)).toBe(expected);
  });

  it.each([["Neither"], ["Le"], ["Le Chatelier or Leclanche cell"], [""]])("hears no single candidate in %j", (spoken) => {
    expect(spokenCandidate(spoken, candidates)).toBeNull();
  });
});
