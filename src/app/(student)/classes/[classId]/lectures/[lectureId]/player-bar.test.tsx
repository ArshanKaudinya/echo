// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PlayerBar } from "./player-bar";
import type { LecturePlayer, PlayerState, PositionChange } from "./player-types";

afterEach(cleanup);

function fakePlayer(state: PlayerState, positionMs: number) {
  let current = positionMs;
  const listeners = new Set<(change: PositionChange) => void>();
  const player: LecturePlayer = {
    state,
    position: {
      getPositionMs: () => current,
      subscribe: (onChange) => {
        listeners.add(onChange);
        return () => {
          listeners.delete(onChange);
        };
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
  };
  const moveTo = (nextMs: number) => {
    current = nextMs;
    for (const listener of listeners) listener("playback");
  };
  return { player, moveTo };
}

describe("PlayerBar", () => {
  it("labels the main button Play while paused and Pause while playing", () => {
    const paused = fakePlayer({ durationMs: 2_530_000, playing: false, audio: "ready", speed: 1, inClip: false }, 0);
    const { rerender } = render(<PlayerBar player={paused.player} />);

    expect(screen.getByRole("button", { name: "Play" })).toBeTruthy();

    const playing = fakePlayer({ durationMs: 2_530_000, playing: true, audio: "ready", speed: 1, inClip: false }, 0);
    rerender(<PlayerBar player={playing.player} />);

    expect(screen.getByRole("button", { name: "Pause" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Play" })).toBeNull();
  });

  it("toggles playback from the main button", async () => {
    const { player } = fakePlayer({ durationMs: 2_530_000, playing: false, audio: "ready", speed: 1, inClip: false }, 0);
    render(<PlayerBar player={player} />);

    await userEvent.click(screen.getByRole("button", { name: "Play" }));

    expect(player.controls.toggle).toHaveBeenCalledOnce();
  });

  it("shows the current speed and cycles it on tap", async () => {
    const { player } = fakePlayer({ durationMs: 2_530_000, playing: false, audio: "ready", speed: 1.5, inClip: false }, 0);
    render(<PlayerBar player={player} />);

    const speed = screen.getByRole("button", { name: "Playback speed 1.5×" });
    expect(speed.textContent).toBe("1.5×");

    await userEvent.click(speed);

    expect(player.controls.cycleSpeed).toHaveBeenCalledOnce();
  });

  it("goes back ten seconds from the −10s button", async () => {
    const { player } = fakePlayer({ durationMs: 2_530_000, playing: true, audio: "ready", speed: 1, inClip: false }, 60_000);
    render(<PlayerBar player={player} />);

    const back = screen.getByRole("button", { name: "Back 10 seconds" });
    expect(back.textContent).toBe("−10s");

    await userEvent.click(back);

    expect(player.controls.skipBack).toHaveBeenCalledOnce();
  });

  it("shows the position and duration and follows the position store", () => {
    const { player, moveTo } = fakePlayer({ durationMs: 2_530_000, playing: true, audio: "ready", speed: 1, inClip: false }, 760_000);
    render(<PlayerBar player={player} />);

    expect(screen.getByText("12:40")).toBeTruthy();
    expect(screen.getByText("42:10")).toBeTruthy();

    act(() => moveTo(80_400));

    const seek = screen.getByRole("slider", { name: "Seek" });
    expect(screen.getByText("1:20")).toBeTruthy();
    expect(seek.getAttribute("aria-valuetext")).toBe("1 min 20 s of 42 min 10 s");
    expect((seek as HTMLInputElement).value).toBe("80");
  });

  it("keeps the Pause label while buffering and marks the button busy", () => {
    const { player } = fakePlayer({ durationMs: 2_530_000, playing: true, audio: "buffering", speed: 1, inClip: false }, 0);
    render(<PlayerBar player={player} />);

    const button = screen.getByRole("button", { name: "Pause" });
    expect(button.getAttribute("aria-busy")).toBe("true");
  });

  it("is not busy once the audio flows", () => {
    const { player } = fakePlayer({ durationMs: 2_530_000, playing: true, audio: "ready", speed: 1, inClip: false }, 0);
    render(<PlayerBar player={player} />);

    expect(screen.getByRole("button", { name: "Pause" }).getAttribute("aria-busy")).toBeNull();
  });

  it("offers a retry in place of Play when the recording failed to load", () => {
    const { player } = fakePlayer({ durationMs: 2_530_000, playing: false, audio: "failed", speed: 1, inClip: false }, 0);
    render(<PlayerBar player={player} />);

    expect(screen.getByRole("button", { name: "Retry loading the recording" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Play" })).toBeNull();
  });

  it("retries a failed recording through the player's toggle", async () => {
    const { player } = fakePlayer({ durationMs: 2_530_000, playing: false, audio: "failed", speed: 1, inClip: false }, 0);
    render(<PlayerBar player={player} />);

    await userEvent.click(screen.getByRole("button", { name: "Retry loading the recording" }));

    expect(player.controls.toggle).toHaveBeenCalledOnce();
  });

  it("hints Space to play while paused", () => {
    const { player } = fakePlayer({ durationMs: 2_530_000, playing: false, audio: "ready", speed: 1, inClip: false }, 0);
    render(<PlayerBar player={player} />);

    expect(screen.getByText("Space to play")).toBeTruthy();
    expect(screen.queryByText("Space to pause")).toBeNull();
  });

  it("hints Space to pause while playing", () => {
    const { player } = fakePlayer({ durationMs: 2_530_000, playing: true, audio: "ready", speed: 1, inClip: false }, 0);
    render(<PlayerBar player={player} />);

    expect(screen.getByText("Space to pause")).toBeTruthy();
    expect(screen.queryByText("Space to play")).toBeNull();
  });

  it("seeks to the slider's value in milliseconds", () => {
    const { player } = fakePlayer({ durationMs: 2_530_000, playing: false, audio: "ready", speed: 1, inClip: false }, 0);
    render(<PlayerBar player={player} />);

    fireEvent.change(screen.getByRole("slider", { name: "Seek" }), { target: { value: "95" } });

    expect(player.controls.seek).toHaveBeenCalledWith(95_000);
  });
});
