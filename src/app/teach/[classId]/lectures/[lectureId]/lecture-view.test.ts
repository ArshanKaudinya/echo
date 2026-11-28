import { describe, expect, it } from "vitest";
import { lectureViewHref, parseLectureView } from "./lecture-view";

describe("parseLectureView", () => {
  it("reads the transcript view", () => {
    expect(parseLectureView("transcript")).toBe("transcript");
  });

  it("falls back to the overview for a missing, unknown or repeated param", () => {
    expect(parseLectureView(undefined)).toBe("overview");
    expect(parseLectureView("chart")).toBe("overview");
    expect(parseLectureView(["transcript", "transcript"])).toBe("overview");
  });
});

describe("lectureViewHref", () => {
  it("adds the view for the transcript", () => {
    expect(lectureViewHref("/teach/c1/lectures/l1", "transcript")).toBe("/teach/c1/lectures/l1?view=transcript");
  });

  it("keeps the overview URL bare", () => {
    expect(lectureViewHref("/teach/c1/lectures/l1", "overview")).toBe("/teach/c1/lectures/l1");
  });
});
