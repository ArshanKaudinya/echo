import { describe, expect, it } from "vitest";
import { parseLineAnswer } from "./line-answer-parsing";

const LINES_BY_LABEL = new Map([
  ["L1", "line one"],
  ["L2", "line two"],
]);

describe("parseLineAnswer", () => {
  it("reads the answer and the cited line", () => {
    const raw = JSON.stringify({ answer: " Stomata are tiny pores on leaves. ", line: "L2" });

    expect(parseLineAnswer(raw, LINES_BY_LABEL)).toEqual({
      kind: "answered",
      text: "Stomata are tiny pores on leaves.",
      line: "line two",
    });
  });

  it("treats a null line as no cited line", () => {
    const raw = JSON.stringify({ answer: "The lecture doesn't cover this. Ask in class!", line: null });

    expect(parseLineAnswer(raw, LINES_BY_LABEL)).toEqual({
      kind: "answered",
      text: "The lecture doesn't cover this. Ask in class!",
      line: null,
    });
  });

  it("treats an unknown label as no cited line", () => {
    const raw = JSON.stringify({ answer: "Stomata are tiny pores.", line: "L9" });

    expect(parseLineAnswer(raw, LINES_BY_LABEL)).toEqual({ kind: "answered", text: "Stomata are tiny pores.", line: null });
  });

  it("treats a missing or non-string line as no cited line", () => {
    expect(parseLineAnswer(JSON.stringify({ answer: "Pores." }), LINES_BY_LABEL)).toEqual({
      kind: "answered",
      text: "Pores.",
      line: null,
    });
    expect(parseLineAnswer(JSON.stringify({ answer: "Pores.", line: 1 }), LINES_BY_LABEL)).toEqual({
      kind: "answered",
      text: "Pores.",
      line: null,
    });
  });

  it("tolerates text around the JSON object", () => {
    const raw = 'Here you go:\n```json\n{"answer": "Tiny pores.", "line": "L1"}\n```';

    expect(parseLineAnswer(raw, LINES_BY_LABEL)).toEqual({ kind: "answered", text: "Tiny pores.", line: "line one" });
  });

  it("calls a reply that is not JSON malformed", () => {
    expect(parseLineAnswer("Stomata are tiny pores.", LINES_BY_LABEL)).toEqual({ kind: "malformed" });
    expect(parseLineAnswer('{"answer": "Tiny pores.", "line": ', LINES_BY_LABEL)).toEqual({ kind: "malformed" });
  });

  it("calls a reply without an answer, or with an empty one, malformed", () => {
    expect(parseLineAnswer(JSON.stringify({ line: "L1" }), LINES_BY_LABEL)).toEqual({ kind: "malformed" });
    expect(parseLineAnswer(JSON.stringify({ answer: "  ", line: "L1" }), LINES_BY_LABEL)).toEqual({ kind: "malformed" });
  });
});
