// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { useClipPlayer } from "./use-clip-player";

const play = vi.fn(() => Promise.resolve());
const pause = vi.fn();

beforeAll(() => {
  HTMLMediaElement.prototype.play = play;
  HTMLMediaElement.prototype.pause = pause;
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const audio = [
  { segmentId: "s0", startMs: 0, endMs: 30_000, audioUrl: "/audio/part-0" },
  { segmentId: "s1", startMs: 30_000, endMs: 60_000, audioUrl: "/audio/part-1" },
  { segmentId: "s2", startMs: 60_000, endMs: 90_000, audioUrl: "/audio/part-2" },
];

function playingElement(): HTMLAudioElement {
  return play.mock.contexts.at(-1) as unknown as HTMLAudioElement;
}

function timeUpdate(element: HTMLAudioElement, seconds: number) {
  element.currentTime = seconds;
  element.dispatchEvent(new Event("timeupdate"));
}

describe("useClipPlayer", () => {
  it("starts in the file that holds the clip and stops at the clip's end", () => {
    const { result } = renderHook(() => useClipPlayer(audio));

    act(() => result.current.toggle("line", { startMs: 35_000, endMs: 41_000 }));
    const element = playingElement();

    expect(element.src).toMatch(/\/audio\/part-1$/);
    expect(element.currentTime).toBe(5);
    expect(result.current.playingKey).toBe("line");

    act(() => timeUpdate(element, 10.9));
    expect(result.current.playingKey).toBe("line");

    act(() => timeUpdate(element, 11));
    expect(result.current.playingKey).toBeNull();
    expect(pause).toHaveBeenCalled();
  });

  it("keeps playing the newer clip when Listen on another line aborts the one still loading", async () => {
    let abortFirst: (error: Error) => void = () => {};
    play.mockImplementationOnce(
      () =>
        new Promise((_, reject) => {
          abortFirst = reject;
        }),
    );
    const { result } = renderHook(() => useClipPlayer(audio));

    act(() => result.current.toggle("first", { startMs: 5_000, endMs: 9_000 }));
    act(() => result.current.toggle("second", { startMs: 35_000, endMs: 41_000 }));
    await act(async () => abortFirst(new DOMException("The play() request was interrupted", "AbortError")));

    expect(result.current.playingKey).toBe("second");
    expect(playingElement().src).toMatch(/\/audio\/part-1$/);
  });

  it("stops when the clip that is playing fails to play", async () => {
    play.mockImplementationOnce(() => Promise.reject(new DOMException("Not allowed", "NotAllowedError")));
    const { result } = renderHook(() => useClipPlayer(audio));

    await act(async () => result.current.toggle("line", { startMs: 35_000, endMs: 41_000 }));

    expect(result.current.playingKey).toBeNull();
  });

  it("carries a clip on into the next file when it runs past the end of one", () => {
    const { result } = renderHook(() => useClipPlayer(audio));

    act(() => result.current.toggle("moment", { startMs: 20_000, endMs: 80_000 }));
    const element = playingElement();
    act(() => {
      element.dispatchEvent(new Event("ended"));
    });

    expect(element.src).toMatch(/\/audio\/part-1$/);
    expect(element.currentTime).toBe(0);
    expect(play).toHaveBeenCalledTimes(2);
    expect(result.current.playingKey).toBe("moment");
  });

  it("stops at the end of the last file the clip needs", () => {
    const { result } = renderHook(() => useClipPlayer(audio));

    act(() => result.current.toggle("moment", { startMs: 20_000, endMs: 30_000 }));
    act(() => {
      playingElement().dispatchEvent(new Event("ended"));
    });

    expect(play).toHaveBeenCalledOnce();
    expect(result.current.playingKey).toBeNull();
  });

  it("stops the playing clip when its button is pressed again, and switches when another is", () => {
    const { result } = renderHook(() => useClipPlayer(audio));

    act(() => result.current.toggle("a", { startMs: 1_000, endMs: 5_000 }));
    act(() => result.current.toggle("b", { startMs: 61_000, endMs: 65_000 }));

    expect(result.current.playingKey).toBe("b");
    expect(playingElement().src).toMatch(/\/audio\/part-2$/);

    act(() => result.current.toggle("b", { startMs: 61_000, endMs: 65_000 }));
    expect(result.current.playingKey).toBeNull();
  });

  it("plays nothing for a time outside the recording", () => {
    const { result } = renderHook(() => useClipPlayer(audio));

    expect(result.current.canPlay({ startMs: 95_000, endMs: 99_000 })).toBe(false);
    act(() => result.current.toggle("late", { startMs: 95_000, endMs: 99_000 }));

    expect(play).not.toHaveBeenCalled();
    expect(result.current.playingKey).toBeNull();
  });
});
