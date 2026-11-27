import { describe, expect, it } from "vitest";
import { visibleLectureStatuses } from "./visibility";

describe("visibleLectureStatuses", () => {
  it("lets teachers see lectures in every status", () => {
    expect(visibleLectureStatuses("teacher")).toEqual(["recording", "draft", "published"]);
  });

  it("lets students see published lectures only", () => {
    expect(visibleLectureStatuses("student")).toEqual(["published"]);
  });
});
