import { describe, expect, it } from "vitest";
import { toMinutesSeconds } from "./playback-time";


describe("toMinutesSeconds", () => {
  it("splits a time into whole minutes and seconds", () => {
    expect(toMinutesSeconds(80_900)).toEqual({ minutes: 1, seconds: 20 });
    expect(toMinutesSeconds(2_520_000)).toEqual({ minutes: 42, seconds: 0 });
  });
});
