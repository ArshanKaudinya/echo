import { describe, expect, it } from "vitest";
import { parseClassAnswer, parseTextbookAnswer } from "./answer-parsing";

describe("parseClassAnswer", () => {
  const segmentsByLabel = new Map([
    ["S1", "segment-a"],
    ["S2", "segment-b"],
    ["S3", "segment-c"],
  ]);

  it("returns the answer and the segments it names, in the model's order", () => {
    const raw = JSON.stringify({ answer: "  Equilibrium shifts to fewer gas moles. ", segments: ["S2", "S1"] });

    expect(parseClassAnswer(raw, segmentsByLabel)).toEqual({
      kind: "answered",
      text: "Equilibrium shifts to fewer gas moles.",
      segments: ["segment-b", "segment-a"],
    });
  });

  it("reports none when the model answers NONE", () => {
    const raw = JSON.stringify({ answer: "NONE", segments: [] });

    expect(parseClassAnswer(raw, segmentsByLabel)).toEqual({ kind: "none" });
  });

  it("drops labels it did not give the model", () => {
    const raw = JSON.stringify({ answer: "It shifts.", segments: ["S9", "S3", "8b0f7a4e-2f0e-4b8e-9a51-0c6a3c5f7d21"] });

    expect(parseClassAnswer(raw, segmentsByLabel)).toEqual({ kind: "answered", text: "It shifts.", segments: ["segment-c"] });
  });

  it("reports none when an answer names no known segment", () => {
    const raw = JSON.stringify({ answer: "It shifts.", segments: ["S9"] });

    expect(parseClassAnswer(raw, segmentsByLabel)).toEqual({ kind: "none" });
  });

  it("keeps the first two segments when more are named", () => {
    const raw = JSON.stringify({ answer: "It shifts.", segments: ["S3", "S1", "S2"] });

    expect(parseClassAnswer(raw, segmentsByLabel)).toEqual({
      kind: "answered",
      text: "It shifts.",
      segments: ["segment-c", "segment-a"],
    });
  });

  it("counts a repeated label once", () => {
    const raw = JSON.stringify({ answer: "It shifts.", segments: ["S1", "S1", "S2"] });

    expect(parseClassAnswer(raw, segmentsByLabel)).toEqual({
      kind: "answered",
      text: "It shifts.",
      segments: ["segment-a", "segment-b"],
    });
  });

  it("reports malformed for text that is not JSON", () => {
    expect(parseClassAnswer("Sure! The answer is S1.", segmentsByLabel)).toEqual({ kind: "malformed" });
  });

  it("reports malformed for JSON of the wrong shape", () => {
    expect(parseClassAnswer(JSON.stringify({ answer: "It shifts." }), segmentsByLabel)).toEqual({ kind: "malformed" });
    expect(parseClassAnswer(JSON.stringify({ answer: 42, segments: [] }), segmentsByLabel)).toEqual({
      kind: "malformed",
    });
  });

  it("reports none for an empty answer", () => {
    const raw = JSON.stringify({ answer: "   ", segments: ["S1"] });

    expect(parseClassAnswer(raw, segmentsByLabel)).toEqual({ kind: "none" });
  });
});

describe("parseTextbookAnswer", () => {
  it("returns the trimmed answer", () => {
    expect(parseTextbookAnswer(JSON.stringify({ answer: " A region where gravity traps light. " }))).toBe(
      "A region where gravity traps light.",
    );
  });

  it("returns null for malformed JSON", () => {
    expect(parseTextbookAnswer("{answer: oops")).toBeNull();
  });

  it("returns null for an empty answer", () => {
    expect(parseTextbookAnswer(JSON.stringify({ answer: "" }))).toBeNull();
  });
});
