// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AudioStatus, LecturePlayer, PositionChange } from "./player-types";
import { useProgressSaver } from "./use-progress-saver";

const LECTURE_ID = "5b0e7c1e-1111-4a5b-9c3d-000000000001";
const PROGRESS_URL = `/api/lectures/${LECTURE_ID}/progress`;

const sendBeacon = vi.fn(() => true);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["performance", "setInterval", "clearInterval"] });
  Object.defineProperty(navigator, "sendBeacon", { configurable: true, value: sendBeacon });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  sendBeacon.mockClear();
  Reflect.deleteProperty(navigator, "sendBeacon");
});

type FakePlayer = LecturePlayer & { moveTo: (ms: number, change: PositionChange) => void };

/** A player whose position moves only when the test says, and tells subscribers why, like the real one. */
function fakePlayer({ atMs, playing, audio }: { atMs: number; playing: boolean; audio: AudioStatus }): FakePlayer {
  let positionMs = atMs;
  const listeners = new Set<(change: PositionChange) => void>();
  return {
    state: { durationMs: 600_000, playing, audio, speed: 1, inClip: false },
    position: {
      getPositionMs: () => positionMs,
      subscribe: (onChange) => {
        listeners.add(onChange);
        return () => listeners.delete(onChange);
      },
    },
    controls: {
      seek: vi.fn(),
      playRange: vi.fn(),
      keepListening: vi.fn(),
      play: vi.fn(),
      pause: vi.fn(),
      toggle: vi.fn(),
      skipBack: vi.fn(),
      cycleSpeed: vi.fn(),
    },
    moveTo: (ms, change) => {
      positionMs = ms;
      for (const listener of listeners) listener(change);
    },
  };
}

function paused(player: FakePlayer): FakePlayer {
  return { ...player, state: { ...player.state, playing: false } };
}

/** Plays on for `ms` of clock time, the playhead keeping pace. */
function playFor(player: FakePlayer, ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
    player.moveTo(player.position.getPositionMs() + ms, "playback");
  });
}

function renderSaver(player: FakePlayer) {
  return renderHook(({ player: current }) => useProgressSaver({ lectureId: LECTURE_ID, player: current }), {
    initialProps: { player },
  });
}

describe("useProgressSaver", () => {
  it("sends the playback heard, with the place to resume, when the student pauses", () => {
    const player = fakePlayer({ atMs: 30_000, playing: true, audio: "ready" });
    const { rerender } = renderSaver(player);

    playFor(player, 1_000);
    playFor(player, 1_000);
    rerender({ player: paused(player) });

    expect(sendBeacon).toHaveBeenCalledExactlyOnceWith(
      PROGRESS_URL,
      JSON.stringify({ positionMs: 32_000, listenedDeltaMs: 2_000 }),
    );
  });

  it("adds nothing for a seek while playing", () => {
    const player = fakePlayer({ atMs: 30_000, playing: true, audio: "ready" });
    const { rerender } = renderSaver(player);

    playFor(player, 1_000);
    act(() => {
      vi.advanceTimersByTime(250);
      player.moveTo(400_000, "jump");
    });
    playFor(player, 1_000);
    rerender({ player: paused(player) });

    expect(sendBeacon).toHaveBeenCalledExactlyOnceWith(
      PROGRESS_URL,
      JSON.stringify({ positionMs: 401_000, listenedDeltaMs: 2_000 }),
    );
  });

  it("adds nothing for a playhead move far faster than the clock", () => {
    const player = fakePlayer({ atMs: 30_000, playing: true, audio: "ready" });
    const { rerender } = renderSaver(player);

    act(() => {
      vi.advanceTimersByTime(250);
      player.moveTo(90_000, "playback");
    });
    rerender({ player: paused(player) });

    expect(sendBeacon).toHaveBeenCalledExactlyOnceWith(PROGRESS_URL, JSON.stringify({ positionMs: 90_000, listenedDeltaMs: 0 }));
  });

  it("adds nothing while the audio is still buffering", () => {
    const player = fakePlayer({ atMs: 30_000, playing: true, audio: "buffering" });
    const { unmount } = renderSaver(player);

    playFor(player, 1_000);
    unmount();

    expect(sendBeacon).toHaveBeenCalledExactlyOnceWith(PROGRESS_URL, JSON.stringify({ positionMs: 31_000, listenedDeltaMs: 0 }));
  });

  it("saves a place moved to while paused as where to resume, with nothing heard", () => {
    const player = fakePlayer({ atMs: 30_000, playing: false, audio: "ready" });
    const { unmount } = renderSaver(player);

    act(() => player.moveTo(95_000, "jump"));
    unmount();

    expect(sendBeacon).toHaveBeenCalledExactlyOnceWith(PROGRESS_URL, JSON.stringify({ positionMs: 95_000, listenedDeltaMs: 0 }));
  });

  it("doesn't send the same listening twice", () => {
    const player = fakePlayer({ atMs: 30_000, playing: true, audio: "ready" });
    const { rerender, unmount } = renderSaver(player);
    playFor(player, 1_000);
    rerender({ player: paused(player) });
    sendBeacon.mockClear();

    unmount();

    expect(sendBeacon).not.toHaveBeenCalled();
  });

  it("keeps the listening for the next save when the beacon is refused", () => {
    sendBeacon.mockReturnValueOnce(false);
    const player = fakePlayer({ atMs: 30_000, playing: true, audio: "ready" });
    const { rerender, unmount } = renderSaver(player);
    playFor(player, 1_000);
    rerender({ player: paused(player) });
    sendBeacon.mockClear();

    unmount();

    expect(sendBeacon).toHaveBeenCalledExactlyOnceWith(PROGRESS_URL, JSON.stringify({ positionMs: 31_000, listenedDeltaMs: 1_000 }));
  });

  it("sends nothing when the lecture closes where it opened", () => {
    const player = fakePlayer({ atMs: 30_000, playing: false, audio: "ready" });
    const { unmount } = renderSaver(player);

    unmount();

    expect(sendBeacon).not.toHaveBeenCalled();
  });
});
