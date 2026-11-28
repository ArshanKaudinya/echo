import { describe, expect, it } from "vitest";
import { parseClassAnswer, parseTextbookAnswer } from "./answer-parsing";

describe("parseClassAnswer", () => {
  const segmentsByLabel = new Map([
    ["S1", "segment-a"],
    ["S2", "segment-b"],
    ["S3", "segment-c"],
  ]);
  const teacherAnswersByLabel = new Map([
    ["T1", "teacher-answer-a"],
    ["T2", "teacher-answer-b"],
  ]);

  it("returns the answer and the segments it names, in the model's order", () => {
    const raw = JSON.stringify({
      answer: "  Equilibrium shifts to fewer gas moles. ",
      segments: ["S2", "S1"],
      teacherAnswers: [],
    });

    expect(parseClassAnswer(raw, segmentsByLabel, teacherAnswersByLabel)).toEqual({
      kind: "answered",
      text: "Equilibrium shifts to fewer gas moles.",
      segments: ["segment-b", "segment-a"],
      teacherAnswers: [],
    });
  });

  it("returns the teacher's answers it names alongside the segments", () => {
    const raw = JSON.stringify({ answer: "It shifts.", segments: ["S1"], teacherAnswers: ["T2", "T1"] });

    expect(parseClassAnswer(raw, segmentsByLabel, teacherAnswersByLabel)).toEqual({
      kind: "answered",
      text: "It shifts.",
      segments: ["segment-a"],
      teacherAnswers: ["teacher-answer-b", "teacher-answer-a"],
    });
  });

  it("counts an answer that cites only a teacher's answer", () => {
    const raw = JSON.stringify({ answer: "Use PV = nRT.", segments: [], teacherAnswers: ["T1"] });

    expect(parseClassAnswer(raw, segmentsByLabel, teacherAnswersByLabel)).toEqual({
      kind: "answered",
      text: "Use PV = nRT.",
      segments: [],
      teacherAnswers: ["teacher-answer-a"],
    });
  });

  it("does not take a T label cited as a segment, or an S label cited as a teacher's answer", () => {
    const raw = JSON.stringify({ answer: "It shifts.", segments: ["T1", "S3"], teacherAnswers: ["S1"] });

    expect(parseClassAnswer(raw, segmentsByLabel, teacherAnswersByLabel)).toEqual({
      kind: "answered",
      text: "It shifts.",
      segments: ["segment-c"],
      teacherAnswers: [],
    });
  });

  it("reports none when the model answers NONE", () => {
    const raw = JSON.stringify({ answer: "NONE", segments: [], teacherAnswers: [] });

    expect(parseClassAnswer(raw, segmentsByLabel, teacherAnswersByLabel)).toEqual({ kind: "none" });
  });

  it("drops labels it did not give the model", () => {
    const raw = JSON.stringify({
      answer: "It shifts.",
      segments: ["S9", "S3", "8b0f7a4e-2f0e-4b8e-9a51-0c6a3c5f7d21"],
      teacherAnswers: ["T7"],
    });

    expect(parseClassAnswer(raw, segmentsByLabel, teacherAnswersByLabel)).toEqual({
      kind: "answered",
      text: "It shifts.",
      segments: ["segment-c"],
      teacherAnswers: [],
    });
  });

  it("reports none when an answer names no known source", () => {
    const raw = JSON.stringify({ answer: "It shifts.", segments: ["S9"], teacherAnswers: ["T9"] });

    expect(parseClassAnswer(raw, segmentsByLabel, teacherAnswersByLabel)).toEqual({ kind: "none" });
  });

  it("counts a repeated label once", () => {
    const raw = JSON.stringify({ answer: "It shifts.", segments: ["S1", "S1", "S2"], teacherAnswers: ["T1", "T1"] });

    expect(parseClassAnswer(raw, segmentsByLabel, teacherAnswersByLabel)).toEqual({
      kind: "answered",
      text: "It shifts.",
      segments: ["segment-a", "segment-b"],
      teacherAnswers: ["teacher-answer-a"],
    });
  });

  it("reports malformed for text that is not JSON", () => {
    expect(parseClassAnswer("Sure! The answer is S1.", segmentsByLabel, teacherAnswersByLabel)).toEqual({
      kind: "malformed",
    });
  });

  it("reports malformed for JSON of the wrong shape", () => {
    expect(
      parseClassAnswer(JSON.stringify({ answer: "It shifts.", segments: [] }), segmentsByLabel, teacherAnswersByLabel),
    ).toEqual({ kind: "malformed" });
    expect(
      parseClassAnswer(
        JSON.stringify({ answer: 42, segments: [], teacherAnswers: [] }),
        segmentsByLabel,
        teacherAnswersByLabel,
      ),
    ).toEqual({ kind: "malformed" });
  });

  it("reports none for an empty answer", () => {
    const raw = JSON.stringify({ answer: "   ", segments: ["S1"], teacherAnswers: [] });

    expect(parseClassAnswer(raw, segmentsByLabel, teacherAnswersByLabel)).toEqual({ kind: "none" });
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
