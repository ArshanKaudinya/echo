import { describe, expect, it } from "vitest";
import { MAX_LINE_MS, MAX_LINE_WORDS, splitIntoLines } from "./split-into-lines";

describe("splitIntoLines", () => {
  it("returns no lines for an empty transcript", () => {
    const lines = splitIntoLines({
      words: [{ text: "Hello.", startMs: 0, endMs: 400 }],
      text: "",
      segmentStartMs: 0,
      segmentEndMs: 30_000,
    });

    expect(lines).toEqual([]);
  });

  it("returns no lines for a transcript of only whitespace", () => {
    const lines = splitIntoLines({ words: [], text: "   \n ", segmentStartMs: 0, segmentEndMs: 30_000 });

    expect(lines).toEqual([]);
  });

  it("covers the whole segment with one line when there are no word timings", () => {
    const lines = splitIntoLines({
      words: [],
      text: "  Pressure shifts the equilibrium. It moves left.  ",
      segmentStartMs: 60_000,
      segmentEndMs: 90_000,
    });

    expect(lines).toEqual([{ startMs: 60_000, endMs: 90_000, text: "Pressure shifts the equilibrium. It moves left." }]);
  });

  it("covers the whole segment with one line when every word is blank", () => {
    const lines = splitIntoLines({
      words: [{ text: " ", startMs: 100, endMs: 200 }],
      text: "Pressure.",
      segmentStartMs: 0,
      segmentEndMs: 30_000,
    });

    expect(lines).toEqual([{ startMs: 0, endMs: 30_000, text: "Pressure." }]);
  });

  it("joins the punctuated words of one sentence with spaces and offsets them by the segment start", () => {
    const lines = splitIntoLines({
      words: [
        { text: "Pressure", startMs: 500, endMs: 900 },
        { text: "shifts", startMs: 900, endMs: 1_300 },
        { text: "equilibrium.", startMs: 1_300, endMs: 2_100 },
      ],
      text: "Pressure shifts equilibrium.",
      segmentStartMs: 30_000,
      segmentEndMs: 60_000,
    });

    expect(lines).toEqual([{ startMs: 30_500, endMs: 32_100, text: "Pressure shifts equilibrium." }]);
  });

  it("ends a line after a full stop, a question mark and an exclamation mark", () => {
    const lines = splitIntoLines({
      words: [
        { text: "Heat", startMs: 0, endMs: 300 },
        { text: "it.", startMs: 300, endMs: 600 },
        { text: "Why?", startMs: 700, endMs: 1_000 },
        { text: "Look", startMs: 1_100, endMs: 1_400 },
        { text: "here!", startMs: 1_400, endMs: 1_800 },
      ],
      text: "Heat it. Why? Look here!",
      segmentStartMs: 0,
      segmentEndMs: 30_000,
    });

    expect(lines).toEqual([
      { startMs: 0, endMs: 600, text: "Heat it." },
      { startMs: 700, endMs: 1_000, text: "Why?" },
      { startMs: 1_100, endMs: 1_800, text: "Look here!" },
    ]);
  });

  it("ends a line after a Devanagari danda", () => {
    const lines = splitIntoLines({
      words: [
        { text: "दबाव", startMs: 0, endMs: 400 },
        { text: "बढ़ता", startMs: 400, endMs: 800 },
        { text: "है।", startMs: 800, endMs: 1_100 },
        { text: "संतुलन", startMs: 1_300, endMs: 1_900 },
        { text: "बदलता", startMs: 1_900, endMs: 2_400 },
        { text: "है।", startMs: 2_400, endMs: 2_700 },
      ],
      text: "दबाव बढ़ता है। संतुलन बदलता है।",
      segmentStartMs: 0,
      segmentEndMs: 30_000,
    });

    expect(lines).toEqual([
      { startMs: 0, endMs: 1_100, text: "दबाव बढ़ता है।" },
      { startMs: 1_300, endMs: 2_700, text: "संतुलन बदलता है।" },
    ]);
  });

  it("splits romanised Hinglish at its punctuation", () => {
    const lines = splitIntoLines({
      words: [
        { text: "Toh", startMs: 0, endMs: 200 },
        { text: "pressure", startMs: 200, endMs: 700 },
        { text: "badhane", startMs: 700, endMs: 1_200 },
        { text: "se", startMs: 1_200, endMs: 1_300 },
        { text: "equilibrium", startMs: 1_300, endMs: 2_000 },
        { text: "shift", startMs: 2_000, endMs: 2_300 },
        { text: "hota", startMs: 2_300, endMs: 2_600 },
        { text: "hai.", startMs: 2_600, endMs: 2_900 },
        { text: "Samjhe?", startMs: 3_200, endMs: 3_800 },
      ],
      text: "Toh pressure badhane se equilibrium shift hota hai. Samjhe?",
      segmentStartMs: 0,
      segmentEndMs: 30_000,
    });

    expect(lines).toEqual([
      { startMs: 0, endMs: 2_900, text: "Toh pressure badhane se equilibrium shift hota hai." },
      { startMs: 3_200, endMs: 3_800, text: "Samjhe?" },
    ]);
  });

  it("splits Hinglish that mixes Latin and Devanagari script at a danda", () => {
    const lines = splitIntoLines({
      words: [
        { text: "Le", startMs: 0, endMs: 200 },
        { text: "Chatelier", startMs: 200, endMs: 800 },
        { text: "का", startMs: 800, endMs: 1_000 },
        { text: "principle", startMs: 1_000, endMs: 1_600 },
        { text: "याद", startMs: 1_600, endMs: 1_900 },
        { text: "रखो।", startMs: 1_900, endMs: 2_300 },
        { text: "Okay?", startMs: 2_500, endMs: 2_900 },
      ],
      text: "Le Chatelier का principle याद रखो। Okay?",
      segmentStartMs: 120_000,
      segmentEndMs: 150_000,
    });

    expect(lines).toEqual([
      { startMs: 120_000, endMs: 122_300, text: "Le Chatelier का principle याद रखो।" },
      { startMs: 122_500, endMs: 122_900, text: "Okay?" },
    ]);
  });

  it("ends a line after punctuation followed by a closing quote or bracket", () => {
    const lines = splitIntoLines({
      words: [
        { text: "He", startMs: 0, endMs: 200 },
        { text: "said", startMs: 200, endMs: 500 },
        { text: '"stop."', startMs: 500, endMs: 900 },
        { text: "(Really!)", startMs: 1_000, endMs: 1_500 },
        { text: "Yes", startMs: 1_600, endMs: 1_900 },
      ],
      text: 'He said "stop." (Really!) Yes',
      segmentStartMs: 0,
      segmentEndMs: 30_000,
    });

    expect(lines).toEqual([
      { startMs: 0, endMs: 900, text: 'He said "stop."' },
      { startMs: 1_000, endMs: 1_500, text: "(Really!)" },
      { startMs: 1_600, endMs: 1_900, text: "Yes" },
    ]);
  });

  it("does not end a line at a decimal point inside a number", () => {
    const lines = splitIntoLines({
      words: [
        { text: "pH", startMs: 0, endMs: 300 },
        { text: "is", startMs: 300, endMs: 500 },
        { text: "7.4", startMs: 500, endMs: 1_100 },
        { text: "here.", startMs: 1_100, endMs: 1_500 },
      ],
      text: "pH is 7.4 here.",
      segmentStartMs: 0,
      segmentEndMs: 30_000,
    });

    expect(lines).toEqual([{ startMs: 0, endMs: 1_500, text: "pH is 7.4 here." }]);
  });

  it("starts a new line before a word that would make the line longer than the time limit", () => {
    expect(MAX_LINE_MS).toBe(12_000);

    const lines = splitIntoLines({
      words: [
        { text: "so", startMs: 0, endMs: 1_000 },
        { text: "the", startMs: 5_000, endMs: 6_000 },
        { text: "reaction", startMs: 11_000, endMs: 12_000 },
        { text: "slows", startMs: 12_000, endMs: 12_001 },
        { text: "down", startMs: 13_000, endMs: 14_000 },
      ],
      text: "so the reaction slows down",
      segmentStartMs: 0,
      segmentEndMs: 30_000,
    });

    expect(lines).toEqual([
      { startMs: 0, endMs: 12_000, text: "so the reaction" },
      { startMs: 12_000, endMs: 14_000, text: "slows down" },
    ]);
  });

  it("keeps a single word longer than the time limit on its own line", () => {
    const lines = splitIntoLines({
      words: [
        { text: "hmm", startMs: 0, endMs: 500 },
        { text: "uhhhh", startMs: 1_000, endMs: 15_000 },
        { text: "okay", startMs: 15_000, endMs: 15_500 },
      ],
      text: "hmm uhhhh okay",
      segmentStartMs: 0,
      segmentEndMs: 30_000,
    });

    expect(lines).toEqual([
      { startMs: 0, endMs: 500, text: "hmm" },
      { startMs: 1_000, endMs: 15_000, text: "uhhhh" },
      { startMs: 15_000, endMs: 15_500, text: "okay" },
    ]);
  });

  it("ends a line when it reaches the word limit", () => {
    expect(MAX_LINE_WORDS).toBe(28);
    const words = Array.from({ length: 30 }, (_, index) => ({
      text: `w${index + 1}`,
      startMs: index * 100,
      endMs: index * 100 + 100,
    }));

    const lines = splitIntoLines({
      words,
      text: words.map((word) => word.text).join(" "),
      segmentStartMs: 0,
      segmentEndMs: 30_000,
    });

    expect(lines).toEqual([
      { startMs: 0, endMs: 2_800, text: words.slice(0, 28).map((word) => word.text).join(" ") },
      { startMs: 2_800, endMs: 3_000, text: "w29 w30" },
    ]);
  });

  it("keeps unpunctuated trailing words as a final line", () => {
    const lines = splitIntoLines({
      words: [
        { text: "First.", startMs: 0, endMs: 500 },
        { text: "and", startMs: 600, endMs: 800 },
        { text: "then", startMs: 800, endMs: 1_000 },
      ],
      text: "First. and then",
      segmentStartMs: 0,
      segmentEndMs: 30_000,
    });

    expect(lines).toEqual([
      { startMs: 0, endMs: 500, text: "First." },
      { startMs: 600, endMs: 1_000, text: "and then" },
    ]);
  });

  it("clamps word times that fall outside the segment", () => {
    const lines = splitIntoLines({
      words: [
        { text: "Early", startMs: -300, endMs: 400 },
        { text: "late.", startMs: 4_500, endMs: 6_000 },
      ],
      text: "Early late.",
      segmentStartMs: 30_000,
      segmentEndMs: 35_000,
    });

    expect(lines).toEqual([{ startMs: 30_000, endMs: 35_000, text: "Early late." }]);
  });

  it("keeps times non-decreasing when word timings go backwards", () => {
    const lines = splitIntoLines({
      words: [
        { text: "One.", startMs: 2_000, endMs: 2_500 },
        { text: "Two.", startMs: 1_000, endMs: 1_200 },
      ],
      text: "One. Two.",
      segmentStartMs: 0,
      segmentEndMs: 30_000,
    });

    expect(lines).toEqual([
      { startMs: 2_000, endMs: 2_500, text: "One." },
      { startMs: 2_500, endMs: 2_500, text: "Two." },
    ]);
  });

  it("rounds fractional word times to whole milliseconds", () => {
    const lines = splitIntoLines({
      words: [{ text: "Hello.", startMs: 120.4, endMs: 480.6 }],
      text: "Hello.",
      segmentStartMs: 0,
      segmentEndMs: 30_000,
    });

    expect(lines).toEqual([{ startMs: 120, endMs: 481, text: "Hello." }]);
  });

  it("trims words and skips blank ones when joining", () => {
    const lines = splitIntoLines({
      words: [
        { text: " Heat ", startMs: 0, endMs: 300 },
        { text: "", startMs: 300, endMs: 350 },
        { text: "it.", startMs: 350, endMs: 600 },
      ],
      text: "Heat it.",
      segmentStartMs: 0,
      segmentEndMs: 30_000,
    });

    expect(lines).toEqual([{ startMs: 0, endMs: 600, text: "Heat it." }]);
  });
});
