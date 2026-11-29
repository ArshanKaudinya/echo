// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AudioChunk } from "@/contracts/student";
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
  const { audioProps, controls } = useLecturePlayer({ chunks: threeChunks, initialPositionMs });
  return (
    <>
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
});
