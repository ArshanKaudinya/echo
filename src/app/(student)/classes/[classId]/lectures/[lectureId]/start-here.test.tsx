// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StartHere } from "./start-here";

afterEach(cleanup);

const photosynthesisMoments = [
  { id: "5b0e7c1e-3333-4a5b-9c3d-000000000001", atMs: 30_000, title: "What leaves need" },
  { id: "5b0e7c1e-3333-4a5b-9c3d-000000000002", atMs: 50_000, title: "Chlorophyll" },
];

describe("StartHere", () => {
  it("plays a moment's clip, up to the next moment", async () => {
    const user = userEvent.setup();
    const onPlayClip = vi.fn();
    render(
      <StartHere moments={photosynthesisMoments} hasPractice={false} onPlayClip={onPlayClip} onOpenPractice={vi.fn()} />,
    );

    await user.click(screen.getByRole("button", { name: "Play “What leaves need” from 0:30" }));

    expect(onPlayClip).toHaveBeenCalledExactlyOnceWith({ startMs: 30_000, endMs: 50_000 });
  });

  it("shows each moment's title and time on its chip", () => {
    render(<StartHere moments={photosynthesisMoments} hasPractice={false} onPlayClip={vi.fn()} onOpenPractice={vi.fn()} />);

    expect(screen.getByRole("button", { name: "Play “Chlorophyll” from 0:50" }).textContent).toBe("Chlorophyll· 0:50");
  });

  it("opens the practice question from its chip", async () => {
    const user = userEvent.setup();
    const onOpenPractice = vi.fn();
    render(<StartHere moments={[]} hasPractice onPlayClip={vi.fn()} onOpenPractice={onOpenPractice} />);

    await user.click(screen.getByRole("button", { name: "Try this yourself" }));

    expect(onOpenPractice).toHaveBeenCalledOnce();
  });

  it("shows nothing when the lecture has no moments and no practice question", () => {
    render(<StartHere moments={[]} hasPractice={false} onPlayClip={vi.fn()} onOpenPractice={vi.fn()} />);

    expect(screen.queryByRole("region", { name: "Start here" })).toBeNull();
  });

  it("is a labelled region when there is something to start with", () => {
    render(<StartHere moments={photosynthesisMoments} hasPractice onPlayClip={vi.fn()} onOpenPractice={vi.fn()} />);

    expect(screen.getByRole("region", { name: "Start here" })).toBeTruthy();
  });
});
