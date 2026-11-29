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
      kind: "cited",
      text: "Stomata are tiny pores on leaves.",
      line: "line two",
    });
  });

  it("calls a null line not covered and drops the model's text", () => {
    const raw = JSON.stringify({ answer: "The lecture doesn't cover this. Ask in class!", line: null });

    expect(parseLineAnswer(raw, LINES_BY_LABEL)).toEqual({ kind: "not_covered" });
  });

  it("calls a label that names none of the given lines not covered, never a citation", () => {
    const raw = JSON.stringify({ answer: "Stomata are tiny pores.", line: "L9" });

    expect(parseLineAnswer(raw, LINES_BY_LABEL)).toEqual({ kind: "not_covered" });
  });

  it("calls a missing or non-string line not covered", () => {
    expect(parseLineAnswer(JSON.stringify({ answer: "Pores." }), LINES_BY_LABEL)).toEqual({ kind: "not_covered" });
    expect(parseLineAnswer(JSON.stringify({ answer: "Pores.", line: 1 }), LINES_BY_LABEL)).toEqual({
      kind: "not_covered",
    });
  });

  it("tolerates text around the JSON object", () => {
    const raw = 'Here you go:\n```json\n{"answer": "Tiny pores.", "line": "L1"}\n```';

    expect(parseLineAnswer(raw, LINES_BY_LABEL)).toEqual({ kind: "cited", text: "Tiny pores.", line: "line one" });
  });

  it("calls a reply that is not JSON malformed", () => {
    expect(parseLineAnswer("Stomata are tiny pores.", LINES_BY_LABEL)).toEqual({ kind: "malformed" });
    expect(parseLineAnswer('{"answer": "Tiny pores.", "line": ', LINES_BY_LABEL)).toEqual({ kind: "malformed" });
  });

  it("calls a reply without an answer, or a citation with an empty one, malformed", () => {
    expect(parseLineAnswer(JSON.stringify({ line: "L1" }), LINES_BY_LABEL)).toEqual({ kind: "malformed" });
    expect(parseLineAnswer(JSON.stringify({ answer: "  ", line: "L1" }), LINES_BY_LABEL)).toEqual({ kind: "malformed" });
  });
});
