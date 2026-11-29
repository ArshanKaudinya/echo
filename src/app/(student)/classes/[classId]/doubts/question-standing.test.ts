import { describe, expect, it } from "vitest";
import { questionStanding } from "./question-standing";

describe("questionStanding", () => {
  it("keeps an answered question answered", () => {
    expect(questionStanding({ status: "answered", sharedWithClass: false })).toBe("answered");
  });

  it("keeps a still-unclear question private until it is shared", () => {
    expect(questionStanding({ status: "unclear", sharedWithClass: false })).toBe("stillUnclear");
  });

  it("puts a shared still-unclear question in class doubts", () => {
    expect(questionStanding({ status: "unclear", sharedWithClass: true })).toBe("inClassDoubts");
  });

  it("puts a shared question that was never rated in class doubts", () => {
    expect(questionStanding({ status: "answered", sharedWithClass: true })).toBe("inClassDoubts");
  });

  it("marks an understood question understood", () => {
    expect(questionStanding({ status: "resolved", sharedWithClass: false })).toBe("understood");
  });

  it("marks a question whose class doubt was taken up as taken up in class", () => {
    expect(questionStanding({ status: "cleared", sharedWithClass: true })).toBe("takenUp");
  });
});
