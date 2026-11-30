// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Profiler } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TranscriptLine } from "@/contracts/lines";
import { NotebookTranscript } from "./notebook-transcript";
import type { PositionChange, PositionStore } from "./player-types";

const scrollTo = vi.fn();
let prefersReducedMotion = false;

beforeEach(() => {
  scrollTo.mockClear();
  prefersReducedMotion = false;
  Object.defineProperty(HTMLElement.prototype, "scrollTo", { configurable: true, value: scrollTo });
  vi.stubGlobal("matchMedia", (query: string) => ({
    get matches() {
      return query === "(prefers-reduced-motion: reduce)" && prefersReducedMotion;
    },
  }));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  Reflect.deleteProperty(HTMLElement.prototype, "scrollTo");
});

function positionAt(initialMs: number): PositionStore & { moveTo: (ms: number) => void } {
  let positionMs = initialMs;
  const listeners = new Set<(change: PositionChange) => void>();
  return {
    getPositionMs: () => positionMs,
    subscribe: (onChange) => {
      listeners.add(onChange);
      return () => listeners.delete(onChange);
    },
    moveTo: (ms) => {
      positionMs = ms;
      act(() => listeners.forEach((onChange) => onChange("playback")));
    },
  };
}

const sunlightLine: TranscriptLine = {
  id: "0b6f4f0e-1c1a-4f57-9a59-4c1f6d1b2a01",
  startMs: 0,
  endMs: 9_000,
  text: "Plants make their own food.",
};
const chlorophyllLine: TranscriptLine = {
  id: "0b6f4f0e-1c1a-4f57-9a59-4c1f6d1b2a02",
  startMs: 9_000,
  endMs: 760_000,
  text: "Chlorophyll traps sunlight.",
};
const stomataLine: TranscriptLine = {
  id: "0b6f4f0e-1c1a-4f57-9a59-4c1f6d1b2a03",
  startMs: 760_000,
  endMs: 790_000,
  text: "Tiny pores called stomata let air in.",
};

function rowOf(text: string): HTMLElement | null {
  return screen.getByRole("button", { name: text }).closest("[data-line-id]");
}

describe("NotebookTranscript", () => {
  it("shows each line's text with its start time in the margin", () => {
    render(
      <NotebookTranscript
        lines={[sunlightLine, chlorophyllLine, stomataLine]}
        askCounts={{}}
        textSize="M"
        position={positionAt(0)}
        focusedLineId={null}
        onLineTap={vi.fn()}
        onPlayFrom={vi.fn()}
        onAskAbout={vi.fn()}
      />,
    );

    expect(screen.getByRole("region", { name: "Transcript" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Chlorophyll traps sunlight." })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Jump to 12:40" }).textContent).toBe("12:40");
    expect(screen.getByRole("button", { name: "Jump to 0:09" })).toBeTruthy();
  });

  it("reports a tap on a line's text or its time with the line's id", async () => {
    const user = userEvent.setup();
    const onLineTap = vi.fn();
    render(
      <NotebookTranscript
        lines={[sunlightLine, chlorophyllLine, stomataLine]}
        askCounts={{}}
        textSize="M"
        position={positionAt(0)}
        focusedLineId={null}
        onLineTap={onLineTap}
        onPlayFrom={vi.fn()}
        onAskAbout={vi.fn()}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Tiny pores called stomata let air in." }));
    await user.click(screen.getByRole("button", { name: "Jump to 0:09" }));

    expect(onLineTap.mock.calls).toEqual([[stomataLine.id], [chlorophyllLine.id]]);
  });

  it("reports a line chosen from the keyboard", async () => {
    const user = userEvent.setup();
    const onLineTap = vi.fn();
    render(
      <NotebookTranscript
        lines={[sunlightLine, chlorophyllLine]}
        askCounts={{}}
        textSize="M"
        position={positionAt(0)}
        focusedLineId={null}
        onLineTap={onLineTap}
        onPlayFrom={vi.fn()}
        onAskAbout={vi.fn()}
      />,
    );

    screen.getByRole("button", { name: "Chlorophyll traps sunlight." }).focus();
    await user.keyboard("{Enter}");

    expect(onLineTap).toHaveBeenCalledWith(chlorophyllLine.id);
  });

  it("shows no line actions while no line is focused", () => {
    render(
      <NotebookTranscript
        lines={[sunlightLine, chlorophyllLine]}
        askCounts={{}}
        textSize="M"
        position={positionAt(0)}
        focusedLineId={null}
        onLineTap={vi.fn()}
        onPlayFrom={vi.fn()}
        onAskAbout={vi.fn()}
      />,
    );

    expect(screen.queryByRole("button", { name: "Play from here" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Ask about this" })).toBeNull();
  });

  it("shows the actions right under the focused line, with how many times it was asked about", () => {
    render(
      <NotebookTranscript
        lines={[sunlightLine, chlorophyllLine, stomataLine]}
        askCounts={{ [sunlightLine.id]: 2, [chlorophyllLine.id]: 10 }}
        textSize="M"
        position={positionAt(0)}
        focusedLineId={chlorophyllLine.id}
        onLineTap={vi.fn()}
        onPlayFrom={vi.fn()}
        onAskAbout={vi.fn()}
      />,
    );

    const buttons = screen.getAllByRole("button").map((button) => button.textContent);
    expect(buttons).toEqual([
      "0:00",
      "Plants make their own food.",
      "0:09",
      "Chlorophyll traps sunlight.",
      "Play from here",
      "Ask about this",
      "12:40",
      "Tiny pores called stomata let air in.",
    ]);
    expect(screen.getByText("10 asked")).toBeTruthy();
    expect(screen.getByText("Asked 10 times")).toBeTruthy();
  });

  it("says asked once when it was asked about once", () => {
    render(
      <NotebookTranscript
        lines={[sunlightLine]}
        askCounts={{ [sunlightLine.id]: 1 }}
        textSize="M"
        position={positionAt(0)}
        focusedLineId={sunlightLine.id}
        onLineTap={vi.fn()}
        onPlayFrom={vi.fn()}
        onAskAbout={vi.fn()}
      />,
    );

    expect(screen.getByText("1 asked")).toBeTruthy();
    expect(screen.getByText("Asked once")).toBeTruthy();
  });

  it("leaves out the asks label when nobody asked about the focused line", () => {
    render(
      <NotebookTranscript
        lines={[sunlightLine]}
        askCounts={{}}
        textSize="M"
        position={positionAt(0)}
        focusedLineId={sunlightLine.id}
        onLineTap={vi.fn()}
        onPlayFrom={vi.fn()}
        onAskAbout={vi.fn()}
      />,
    );

    expect(screen.getByRole("button", { name: "Play from here" })).toBeTruthy();
    expect(screen.queryByText(/asked/)).toBeNull();
  });

  it("plays from or asks about the focused line", async () => {
    const user = userEvent.setup();
    const onPlayFrom = vi.fn();
    const onAskAbout = vi.fn();
    const onLineTap = vi.fn();
    render(
      <NotebookTranscript
        lines={[sunlightLine, chlorophyllLine]}
        askCounts={{}}
        textSize="M"
        position={positionAt(0)}
        focusedLineId={chlorophyllLine.id}
        onLineTap={onLineTap}
        onPlayFrom={onPlayFrom}
        onAskAbout={onAskAbout}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Play from here" }));
    await user.click(screen.getByRole("button", { name: "Ask about this" }));

    expect(onPlayFrom).toHaveBeenCalledExactlyOnceWith(chlorophyllLine.id);
    expect(onAskAbout).toHaveBeenCalledExactlyOnceWith(chlorophyllLine.id);
    expect(onLineTap).not.toHaveBeenCalled();
  });

  it("marks no line before the first one starts", () => {
    const laterLine = { ...sunlightLine, startMs: 5_000 };
    render(
      <NotebookTranscript
        lines={[laterLine]}
        askCounts={{}}
        textSize="M"
        position={positionAt(1_000)}
        focusedLineId={null}
        onLineTap={vi.fn()}
        onPlayFrom={vi.fn()}
        onAskAbout={vi.fn()}
      />,
    );

    expect(rowOf("Plants make their own food.")?.hasAttribute("data-active")).toBe(false);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it("moves the active line with the playback position without re-rendering the transcript", () => {
    const position = positionAt(10_000);
    const onRender = vi.fn();
    render(
      <Profiler id="transcript" onRender={onRender}>
        <NotebookTranscript
          lines={[sunlightLine, chlorophyllLine, stomataLine]}
          askCounts={{}}
          textSize="M"
          position={position}
          focusedLineId={null}
          onLineTap={vi.fn()}
          onPlayFrom={vi.fn()}
          onAskAbout={vi.fn()}
        />
      </Profiler>,
    );
    expect(rowOf("Chlorophyll traps sunlight.")?.getAttribute("aria-current")).toBe("true");
    const rendersAfterMount = onRender.mock.calls.length;

    position.moveTo(770_000);

    const previousRow = rowOf("Chlorophyll traps sunlight.");
    const activeRow = rowOf("Tiny pores called stomata let air in.");
    expect(previousRow?.hasAttribute("data-active")).toBe(false);
    expect(previousRow?.hasAttribute("aria-current")).toBe(false);
    expect(activeRow?.hasAttribute("data-active")).toBe(true);
    expect(activeRow?.getAttribute("aria-current")).toBe("true");
    expect(onRender).toHaveBeenCalledTimes(rendersAfterMount);
  });

  it("scrolls to the active line instantly at first, then smoothly as playback moves on", () => {
    const position = positionAt(0);
    render(
      <NotebookTranscript
        lines={[sunlightLine, chlorophyllLine, stomataLine]}
        askCounts={{}}
        textSize="M"
        position={position}
        focusedLineId={null}
        onLineTap={vi.fn()}
        onPlayFrom={vi.fn()}
        onAskAbout={vi.fn()}
      />,
    );

    position.moveTo(9_500);
    position.moveTo(9_900);

    expect(scrollTo.mock.calls.map(([options]) => options.behavior)).toEqual(["instant", "smooth"]);
  });

  it("always scrolls instantly when the viewer prefers reduced motion", () => {
    prefersReducedMotion = true;
    const position = positionAt(0);
    render(
      <NotebookTranscript
        lines={[sunlightLine, chlorophyllLine, stomataLine]}
        askCounts={{}}
        textSize="M"
        position={position}
        focusedLineId={null}
        onLineTap={vi.fn()}
        onPlayFrom={vi.fn()}
        onAskAbout={vi.fn()}
      />,
    );

    position.moveTo(9_500);
    position.moveTo(770_000);

    expect(scrollTo.mock.calls.map(([options]) => options.behavior)).toEqual(["instant", "instant", "instant"]);
  });

  it("stops following playback while the student scrolls the transcript, and for a few seconds after", () => {
    vi.useFakeTimers();
    const position = positionAt(0);
    render(
      <NotebookTranscript
        lines={[sunlightLine, chlorophyllLine, stomataLine]}
        askCounts={{}}
        textSize="M"
        position={position}
        focusedLineId={null}
        onLineTap={vi.fn()}
        onPlayFrom={vi.fn()}
        onAskAbout={vi.fn()}
      />,
    );
    const transcript = screen.getByRole("region", { name: "Transcript" });
    scrollTo.mockClear();

    fireEvent.wheel(transcript);
    position.moveTo(9_500);
    expect(rowOf("Chlorophyll traps sunlight.")?.getAttribute("aria-current")).toBe("true");
    expect(scrollTo).not.toHaveBeenCalled();

    vi.advanceTimersByTime(4_000);
    position.moveTo(770_000);

    expect(scrollTo).toHaveBeenCalledOnce();
  });

  it("pauses following for scrolling keys and touch, and resumes on a tap in the transcript", () => {
    const position = positionAt(0);
    render(
      <NotebookTranscript
        lines={[sunlightLine, chlorophyllLine, stomataLine]}
        askCounts={{}}
        textSize="M"
        position={position}
        focusedLineId={null}
        onLineTap={vi.fn()}
        onPlayFrom={vi.fn()}
        onAskAbout={vi.fn()}
      />,
    );
    const transcript = screen.getByRole("region", { name: "Transcript" });
    scrollTo.mockClear();

    fireEvent.keyDown(transcript, { key: "PageDown" });
    position.moveTo(9_500);
    fireEvent.touchMove(transcript);
    position.moveTo(0);
    expect(scrollTo).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Tiny pores called stomata let air in." }));
    position.moveTo(770_000);

    expect(scrollTo).toHaveBeenCalledOnce();
  });

  it("keeps the line times out of the Tab order, since the line text does the same", () => {
    render(
      <NotebookTranscript
        lines={[sunlightLine]}
        askCounts={{}}
        textSize="M"
        position={positionAt(0)}
        focusedLineId={null}
        onLineTap={vi.fn()}
        onPlayFrom={vi.fn()}
        onAskAbout={vi.fn()}
      />,
    );

    expect(screen.getByRole("button", { name: "Jump to 0:00" }).tabIndex).toBe(-1);
    expect(screen.getByRole("button", { name: "Plants make their own food." }).tabIndex).toBe(0);
  });

  it("scrolls instantly again when the lines change", () => {
    const position = positionAt(0);
    const { rerender } = render(
      <NotebookTranscript
        lines={[sunlightLine, chlorophyllLine]}
        askCounts={{}}
        textSize="M"
        position={position}
        focusedLineId={null}
        onLineTap={vi.fn()}
        onPlayFrom={vi.fn()}
        onAskAbout={vi.fn()}
      />,
    );
    position.moveTo(9_500);

    rerender(
      <NotebookTranscript
        lines={[sunlightLine, chlorophyllLine, stomataLine]}
        askCounts={{}}
        textSize="M"
        position={position}
        focusedLineId={null}
        onLineTap={vi.fn()}
        onPlayFrom={vi.fn()}
        onAskAbout={vi.fn()}
      />,
    );

    expect(scrollTo.mock.calls.map(([options]) => options.behavior)).toEqual(["instant", "smooth", "instant"]);
  });
});
