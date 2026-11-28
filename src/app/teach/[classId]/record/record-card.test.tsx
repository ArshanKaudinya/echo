// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RecordCard } from "./record-card";

afterEach(cleanup);

describe("RecordCard", () => {
  it("submits the topic form to start", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn((event: SubmitEvent) => event.preventDefault());
    render(
      <form onSubmit={(event) => onSubmit(event.nativeEvent as SubmitEvent)}>
        <RecordCard phase="idle" starting={false} elapsedMs={0} onStop={() => {}}>
          Tap to start.
        </RecordCard>
      </form>,
    );

    await user.click(screen.getByRole("button", { name: "Start recording" }));

    expect(onSubmit).toHaveBeenCalledOnce();
    expect(screen.getByText("0:00")).toBeTruthy();
  });

  it("stops without submitting while recording", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    const onStop = vi.fn();
    render(
      <form onSubmit={onSubmit}>
        <RecordCard phase="recording" starting={false} elapsedMs={67_000} onStop={onStop}>
          Recording… tap to stop
        </RecordCard>
      </form>,
    );

    await user.click(screen.getByRole("button", { name: "Stop recording" }));

    expect(onStop).toHaveBeenCalledOnce();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText("1:07")).toBeTruthy();
  });

  it("can't be pressed while the transcript is being made", () => {
    render(
      <RecordCard phase="processing" starting={false} elapsedMs={67_000} onStop={() => {}}>
        Making the transcript…
      </RecordCard>,
    );

    expect(screen.getByRole("button", { name: "Start recording" }).hasAttribute("disabled")).toBe(true);
  });
});
