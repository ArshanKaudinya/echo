import { describe, expect, it } from "vitest";
import { momentClip } from "./moment-clip";

const photosynthesisMoments = [
  { id: "5b0e7c1e-3333-4a5b-9c3d-000000000001", atMs: 30_000, title: "What leaves need" },
  { id: "5b0e7c1e-3333-4a5b-9c3d-000000000002", atMs: 50_000, title: "Chlorophyll" },
  { id: "5b0e7c1e-3333-4a5b-9c3d-000000000003", atMs: 400_000, title: "Stomata" },
];

describe("momentClip", () => {
  it("ends where the next moment starts when that comes within a minute", () => {
    expect(momentClip(photosynthesisMoments, 0)).toEqual({ startMs: 30_000, endMs: 50_000 });
  });

  it("ends a minute in when the next moment is further away", () => {
    expect(momentClip(photosynthesisMoments, 1)).toEqual({ startMs: 50_000, endMs: 110_000 });
  });

  it("ends a minute in for the last moment", () => {
    expect(momentClip(photosynthesisMoments, 2)).toEqual({ startMs: 400_000, endMs: 460_000 });
  });

  it("skips a later moment marked at the same instant", () => {
    const sameInstant = [
      { id: "5b0e7c1e-3333-4a5b-9c3d-000000000004", atMs: 30_000, title: "Light" },
      { id: "5b0e7c1e-3333-4a5b-9c3d-000000000005", atMs: 30_000, title: "Sunlight" },
    ];

    expect(momentClip(sameInstant, 0)).toEqual({ startMs: 30_000, endMs: 90_000 });
  });

  it("is null for a moment that isn't there", () => {
    expect(momentClip(photosynthesisMoments, 3)).toBeNull();
  });
});
