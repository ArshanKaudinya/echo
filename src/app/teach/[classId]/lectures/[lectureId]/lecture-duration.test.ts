import { describe, expect, it } from "vitest";
import { formatLectureDuration } from "./lecture-duration";

const minutesLabel = (minutes: number) => `${minutes} min`;

describe("formatLectureDuration", () => {
  it("reads a 25-second lecture as a clock", () => {
    expect(formatLectureDuration(25_000, minutesLabel)).toBe("0:25");
  });

  it("reads a lecture just under ten minutes as a clock", () => {
    expect(formatLectureDuration(9 * 60_000 + 59_000, minutesLabel)).toBe("9:59");
  });

  it("reads a ten-minute lecture in minutes", () => {
    expect(formatLectureDuration(10 * 60_000, minutesLabel)).toBe("10 min");
  });

  it("rounds a long lecture to the nearest minute", () => {
    expect(formatLectureDuration(42 * 60_000 + 31_000, minutesLabel)).toBe("43 min");
  });

  it("reads an empty recording as 0:00", () => {
    expect(formatLectureDuration(0, minutesLabel)).toBe("0:00");
  });
});
