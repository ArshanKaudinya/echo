import { describe, expect, it } from "vitest";
import { formatClock, formatDayMonth } from "./format";

describe("formatClock", () => {
  it("shows minutes and seconds, rounding down", () => {
    expect(formatClock(0)).toBe("0:00");
    expect(formatClock(59_999)).toBe("0:59");
    expect(formatClock(90_000)).toBe("1:30");
  });

  it("keeps counting minutes past an hour", () => {
    expect(formatClock(75 * 60_000 + 4_000)).toBe("75:04");
  });
});

describe("formatDayMonth", () => {
  it("shows the day and short month in English", () => {
    expect(formatDayMonth("2026-11-10T09:00:00.000Z", "en")).toBe("10 Nov");
  });

  it("shows the day and short month in Hindi", () => {
    expect(formatDayMonth("2026-11-10T09:00:00.000Z", "hi")).toBe("10 नव॰");
  });

  it("uses the date in India for a class that started before midnight UTC, in English", () => {
    expect(formatDayMonth("2026-11-09T20:00:00.000Z", "en")).toBe("10 Nov");
  });

  it("uses the date in India for a class that started before midnight UTC, in Hindi", () => {
    expect(formatDayMonth("2026-11-09T20:00:00.000Z", "hi")).toBe("10 नव॰");
  });
});
