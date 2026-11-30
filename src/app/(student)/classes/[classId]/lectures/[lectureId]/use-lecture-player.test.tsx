// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AudioChunk } from "@/contracts/lines";
import { ToastProvider } from "@/components/ui/toast";
import { useLecturePlayer } from "./use-lecture-player";

const threeChunks: AudioChunk[] = [
  { segmentId: "5b0e7c1e-aaaa-4a5b-9c3d-000000000001", startMs: 0, endMs: 60_000, audioUrl: "/api/audio/lectures/l/0.webm" },
  { segmentId: "5b0e7c1e-aaaa-4a5b-9c3d-000000000002", startMs: 60_000, endMs: 120_000, audioUrl: "/api/audio/lectures/l/1.webm" },
  { segmentId: "5b0e7c1e-aaaa-4a5b-9c3d-000000000003", startMs: 120_000, endMs: 180_000, audioUrl: "/api/audio/lectures/l/2.webm" },
];

const fetchAudio = vi.fn(async () => new Response(new Blob(["webm"], { type: "audio/webm" })));

beforeEach(() => {
  vi.stubGlobal("fetch", fetchAudio);
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockReturnValue(undefined);
  URL.createObjectURL = vi.fn(() => "blob:chunk");
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  fetchAudio.mockClear();
});

function Player({ initialPositionMs }: { initialPositionMs: number }) {
  const { audioProps, controls, state } = useLecturePlayer({ chunks: threeChunks, initialPositionMs });
  return (
    <>
      <p>
        {state.playing ? "Playing" : "Paused"}
        {state.inClip && " a clip"}
      </p>
      <button type="button" onClick={() => controls.playRange(5_000, 9_000)}>
        Hear 0:05 to 0:09
      </button>
      <button type="button" onClick={controls.keepListening}>
        Keep listening
      </button>
      <button type="button" onClick={controls.play}>
        Play
      </button>
      <button type="button" onClick={controls.pause}>
        Pause
      </button>
      <button type="button" onClick={() => controls.seek(150_000)}>
        Tap the line at 2:30
      </button>
      <audio {...audioProps} />
    </>
  );
}

function renderPlayer(initialPositionMs: number) {
  return render(
    <ToastProvider>
      <Player initialPositionMs={initialPositionMs} />
    </ToastProvider>,
  );
}

function fetchedUrls(): string[] {
  return fetchAudio.mock.calls.map((call) => String((call as unknown[])[0]));
}

describe("useLecturePlayer", () => {
  it("downloads no audio before the student presses Play", async () => {
    renderPlayer(95_000);
    await act(() => Promise.resolve());

    expect(fetchAudio).not.toHaveBeenCalled();
  });

  it("downloads nothing when a line is tapped while paused", async () => {
    const user = userEvent.setup();
    renderPlayer(0);

    await user.click(screen.getByRole("button", { name: "Tap the line at 2:30" }));

    expect(fetchAudio).not.toHaveBeenCalled();
  });

  it("plays from the start without waiting and fetches the next chunk ahead", async () => {
    const user = userEvent.setup();
    renderPlayer(0);

    await user.click(screen.getByRole("button", { name: "Play" }));

    expect(document.querySelector("audio")?.getAttribute("src")).toBe("/api/audio/lectures/l/0.webm");
    expect(fetchedUrls()).toEqual(["/api/audio/lectures/l/1.webm"]);
  });

  it("fetches the whole chunk before playing from its middle, so WebM can seek", async () => {
    const user = userEvent.setup();
    renderPlayer(95_000);

    await user.click(screen.getByRole("button", { name: "Play" }));
    await act(() => Promise.resolve());

    expect(fetchedUrls()[0]).toBe("/api/audio/lectures/l/1.webm");
    expect(document.querySelector("audio")?.getAttribute("src")).toBe("blob:chunk");
  });

  it("plays from a line tapped while paused, fetching only that chunk and the one after", async () => {
    const user = userEvent.setup();
    renderPlayer(0);

    await user.click(screen.getByRole("button", { name: "Tap the line at 2:30" }));
    await user.click(screen.getByRole("button", { name: "Play" }));
    await act(() => Promise.resolve());

    expect(fetchedUrls()).toEqual(["/api/audio/lectures/l/2.webm"]);
    expect(document.querySelector("audio")?.getAttribute("src")).toBe("blob:chunk");
  });

  it("plays a clip and stops at its end, until the student keeps listening", async () => {
    const user = userEvent.setup();
    const play = vi.mocked(HTMLMediaElement.prototype.play);
    renderPlayer(0);

    await user.click(screen.getByRole("button", { name: "Hear 0:05 to 0:09" }));
    await act(() => Promise.resolve());
    const audio = document.querySelector("audio")!;
    fireEvent.loadedMetadata(audio);
    reachSecond(audio, 7);
    expect(screen.getByText("Playing a clip")).toBeTruthy();

    reachSecond(audio, 9.1);
    expect(screen.getByText("Paused a clip")).toBeTruthy();
    const playsBeforeKeepListening = play.mock.calls.length;

    await user.click(screen.getByRole("button", { name: "Keep listening" }));
    reachSecond(audio, 12);

    expect(screen.getByText("Playing")).toBeTruthy();
    expect(play.mock.calls.length).toBeGreaterThan(playsBeforeKeepListening);
  });

  it("leaves the clip when the student seeks", async () => {
    const user = userEvent.setup();
    renderPlayer(0);

    await user.click(screen.getByRole("button", { name: "Hear 0:05 to 0:09" }));
    await user.click(screen.getByRole("button", { name: "Tap the line at 2:30" }));

    expect(screen.getByText("Playing")).toBeTruthy();
  });
});

/** The element's playhead reaches `seconds` into its chunk and reports it, as a playing `<audio>` does. */
function reachSecond(audio: HTMLAudioElement, seconds: number) {
  Object.defineProperty(audio, "currentTime", { configurable: true, writable: true, value: seconds });
  fireEvent.timeUpdate(audio);
}
