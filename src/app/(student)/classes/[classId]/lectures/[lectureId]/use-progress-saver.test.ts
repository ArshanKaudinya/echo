// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AudioStatus, LecturePlayer } from "./player-types";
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

type FakePlayer = LecturePlayer & { moveTo: (ms: number) => void };

/** A player whose position moves only when the test says, and tells subscribers like the real one. */
function fakePlayer({ atMs, playing, audio }: { atMs: number; playing: boolean; audio: AudioStatus }): FakePlayer {
  let positionMs = atMs;
  const listeners = new Set<() => void>();
  return {
    state: { durationMs: 600_000, playing, audio, speed: 1 },
    position: {
      getPositionMs: () => positionMs,
      subscribe: (onChange) => {
        listeners.add(onChange);
        return () => listeners.delete(onChange);
      },
    },
    controls: { seek: vi.fn(), play: vi.fn(), pause: vi.fn(), toggle: vi.fn(), skipBack: vi.fn(), cycleSpeed: vi.fn() },
    moveTo: (ms) => {
      positionMs = ms;
      for (const listener of listeners) listener();
    },
  };
}

function withState(player: FakePlayer, state: { playing: boolean; audio: AudioStatus }): FakePlayer {
  return { ...player, state: { ...player.state, ...state } };
}

describe("useProgressSaver", () => {
  it("saves nothing when the student only seeks while paused", () => {
    const player = fakePlayer({ atMs: 30_000, playing: false, audio: "ready" });
    const { unmount } = renderHook(() => useProgressSaver({ lectureId: LECTURE_ID, player }));

    act(() => player.moveTo(95_000));
    unmount();

    expect(sendBeacon).not.toHaveBeenCalled();
  });

  it("saves nothing when the position moves while the audio is still buffering", () => {
    const player = fakePlayer({ atMs: 30_000, playing: true, audio: "buffering" });
    const { unmount } = renderHook(() => useProgressSaver({ lectureId: LECTURE_ID, player }));

    act(() => player.moveTo(95_000));
    unmount();

    expect(sendBeacon).not.toHaveBeenCalled();
  });

  it("saves the place listening reached when the student pauses", () => {
    const playingPlayer = fakePlayer({ atMs: 30_000, playing: true, audio: "ready" });
    const { rerender } = renderHook(({ player }) => useProgressSaver({ lectureId: LECTURE_ID, player }), {
      initialProps: { player: playingPlayer },
    });

    act(() => playingPlayer.moveTo(42_000));
    rerender({ player: withState(playingPlayer, { playing: false, audio: "ready" }) });

    expect(sendBeacon).toHaveBeenCalledExactlyOnceWith(
      `/api/lectures/${LECTURE_ID}/progress`,
      JSON.stringify({ positionMs: 42_000, listenedDeltaMs: 0 }),
    );
  });

  it("doesn't save a seek made after the listened place was saved", () => {
    const playingPlayer = fakePlayer({ atMs: 30_000, playing: true, audio: "ready" });
    const { rerender, unmount } = renderHook(({ player }) => useProgressSaver({ lectureId: LECTURE_ID, player }), {
      initialProps: { player: playingPlayer },
    });
    act(() => playingPlayer.moveTo(42_000));
    const pausedPlayer = withState(playingPlayer, { playing: false, audio: "ready" });
    rerender({ player: pausedPlayer });
    sendBeacon.mockClear();

    act(() => pausedPlayer.moveTo(500_000));
    unmount();

    expect(sendBeacon).not.toHaveBeenCalled();
  });

  it("sends nothing when the lecture closes where it opened", () => {
    const player = fakePlayer({ atMs: 30_000, playing: false, audio: "ready" });
    const { unmount } = renderHook(() => useProgressSaver({ lectureId: LECTURE_ID, player }));

    unmount();

    expect(sendBeacon).not.toHaveBeenCalled();
  });
});
