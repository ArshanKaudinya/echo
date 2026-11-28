// @vitest-environment jsdom
import { cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LecturePlayer } from "./player-types";
import { useProgressSaver } from "./use-progress-saver";

const LECTURE_ID = "5b0e7c1e-1111-4a5b-9c3d-000000000001";

const sendBeacon = vi.fn(() => true);

beforeEach(() => {
  Object.defineProperty(navigator, "sendBeacon", { configurable: true, value: sendBeacon });
});

afterEach(() => {
  cleanup();
  sendBeacon.mockClear();
  Reflect.deleteProperty(navigator, "sendBeacon");
});

function pausedPlayerAt(initialMs: number): LecturePlayer & { moveTo: (ms: number) => void } {
  let positionMs = initialMs;
  return {
    state: { durationMs: 600_000, playing: false, audio: "ready", speed: 1 },
    position: { getPositionMs: () => positionMs, subscribe: () => () => {} },
    controls: { seek: vi.fn(), play: vi.fn(), pause: vi.fn(), toggle: vi.fn(), skipBack: vi.fn(), cycleSpeed: vi.fn() },
    moveTo: (ms) => {
      positionMs = ms;
    },
  };
}

describe("useProgressSaver", () => {
  it("saves a seek made while paused when the lecture closes", () => {
    const player = pausedPlayerAt(30_000);
    const { unmount } = renderHook(() => useProgressSaver({ lectureId: LECTURE_ID, player }));

    player.moveTo(95_000);
    unmount();

    expect(sendBeacon).toHaveBeenCalledExactlyOnceWith(
      `/api/lectures/${LECTURE_ID}/progress`,
      JSON.stringify({ positionMs: 95_000 }),
    );
  });

  it("sends nothing when the lecture closes where it opened", () => {
    const player = pausedPlayerAt(30_000);
    const { unmount } = renderHook(() => useProgressSaver({ lectureId: LECTURE_ID, player }));

    unmount();

    expect(sendBeacon).not.toHaveBeenCalled();
  });
});
