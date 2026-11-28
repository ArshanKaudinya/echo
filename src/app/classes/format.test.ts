import { describe, expect, it } from "vitest";
import { formatClock, formatDate, formatDayLongMonth, formatDayMonth } from "./format";

describe("formatClock", () => {
  it("shows minutes and seconds, rounding down", () => {
    expect(formatClock(0)).toBe("00:00");
    expect(formatClock(59_999)).toBe("00:59");
    expect(formatClock(90_000)).toBe("01:30");
  });

  it("keeps counting minutes past an hour", () => {
    expect(formatClock(75 * 60_000 + 4_000)).toBe("75:04");
  });
});

describe("formatDate", () => {
  it("uses India time, so a late-evening UTC time lands on the next day", () => {
    expect(formatDate("2026-11-27T20:00:00.000Z")).toBe("28 Nov 2026");
  });
});

describe("formatDayMonth", () => {
  it("shows the day and short month", () => {
    expect(formatDayMonth("2026-11-10T09:00:00.000Z")).toBe("10 Nov");
  });

  it("uses the date in India for a class that started before midnight UTC", () => {
    expect(formatDayMonth("2026-11-09T20:00:00.000Z")).toBe("10 Nov");
  });
});

describe("formatDayLongMonth", () => {
  it("spells out the month", () => {
    expect(formatDayLongMonth("2026-10-29T04:30:00.000Z")).toBe("29 October");
  });

  it("uses the India date for a lecture late in the UTC evening", () => {
    expect(formatDayLongMonth("2026-10-29T20:00:00.000Z")).toBe("30 October");
  });
});
