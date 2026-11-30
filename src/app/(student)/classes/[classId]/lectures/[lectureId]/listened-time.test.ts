import { describe, expect, it } from "vitest";
import { heardBetween } from "./listened-time";

describe("heardBetween", () => {
  it("counts playback that kept pace with the clock", () => {
    expect(heardBetween({ positionMs: 30_000, atMs: 1_000 }, { positionMs: 30_250, atMs: 1_250 }, 1)).toBe(250);
  });

  it("counts playback at double speed as twice the clock time", () => {
    expect(heardBetween({ positionMs: 30_000, atMs: 1_000 }, { positionMs: 30_500, atMs: 1_250 }, 2)).toBe(500);
  });

  it("counts nothing for a move more than 1.5 times faster than the speed allows", () => {
    expect(heardBetween({ positionMs: 30_000, atMs: 1_000 }, { positionMs: 30_400, atMs: 1_250 }, 1)).toBe(0);
  });

  it("counts nothing for a move backwards", () => {
    expect(heardBetween({ positionMs: 30_000, atMs: 1_000 }, { positionMs: 20_000, atMs: 1_250 }, 1)).toBe(0);
  });
});
