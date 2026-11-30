import { describe, expect, it } from "vitest";
import { lectureViewHref, parseLectureView } from "./lecture-view";

describe("parseLectureView", () => {
  it("reads each named view", () => {
    expect(parseLectureView("practice")).toBe("practice");
    expect(parseLectureView("moments")).toBe("moments");
    expect(parseLectureView("transcript")).toBe("transcript");
  });

  it("falls back to Needs a reply for a missing, unknown, retired or repeated param", () => {
    expect(parseLectureView(undefined)).toBe("doubts");
    expect(parseLectureView("chart")).toBe("doubts");
    expect(parseLectureView("overview")).toBe("doubts");
    expect(parseLectureView(["transcript", "transcript"])).toBe("doubts");
  });
});

describe("lectureViewHref", () => {
  it("adds the view for every view but the default", () => {
    expect(lectureViewHref("/teach/c1/lectures/l1", "transcript")).toBe("/teach/c1/lectures/l1?view=transcript");
    expect(lectureViewHref("/teach/c1/lectures/l1", "moments")).toBe("/teach/c1/lectures/l1?view=moments");
  });

  it("keeps the Needs a reply URL bare", () => {
    expect(lectureViewHref("/teach/c1/lectures/l1", "doubts")).toBe("/teach/c1/lectures/l1");
  });
});
