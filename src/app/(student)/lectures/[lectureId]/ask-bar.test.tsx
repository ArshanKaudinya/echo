// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { LineRef } from "@/contracts/lines";
import { ToastProvider } from "@/components/ui/toast";
import { AskBar } from "./ask-bar";

afterEach(cleanup);

const CLASS_ID = "5b0e7c1e-0000-4a5b-9c3d-00000000000c";

const chlorophyllLine: LineRef = {
  id: "5b0e7c1e-2222-4a5b-9c3d-000000000002",
  startMs: 760_000,
  text: "Chlorophyll traps sunlight.",
};

type BarProps = Parameters<typeof AskBar>[0];

function renderBar(props: Partial<BarProps>) {
  return render(
    <ToastProvider>
      <AskBar
        classId={CLASS_ID}
        contextLine={null}
        onClearContext={vi.fn()}
        onAsk={vi.fn()}
        classDoubtCount={0}
        onOpenClassDoubts={vi.fn()}
        {...props}
      />
    </ToastProvider>,
  );
}

describe("AskBar", () => {
  it("offers the class doubts when classmates have some and no line is chosen", async () => {
    const user = userEvent.setup();
    const onOpenClassDoubts = vi.fn();
    renderBar({ classDoubtCount: 4, onOpenClassDoubts });

    await user.click(screen.getByRole("button", { name: "Class doubts · 4" }));

    expect(onOpenClassDoubts).toHaveBeenCalledOnce();
  });

  it("hides the class doubts button when there are none", () => {
    renderBar({ classDoubtCount: 0 });

    expect(screen.queryByRole("button", { name: /Class doubts/ })).toBeNull();
  });

  it("hides the class doubts button while a context line is chosen", () => {
    renderBar({ classDoubtCount: 4, contextLine: chlorophyllLine });

    expect(screen.queryByRole("button", { name: /Class doubts/ })).toBeNull();
    expect(screen.getByText("About 12:40")).toBeTruthy();
  });

  it("shows no context row without a context line", () => {
    renderBar({ classDoubtCount: 0 });

    expect(screen.queryByRole("button", { name: "Remove" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Explain this simply" })).toBeNull();
  });

  it("clears the context line from the chip", async () => {
    const user = userEvent.setup();
    const onClearContext = vi.fn();
    renderBar({ contextLine: chlorophyllLine, onClearContext });

    await user.click(screen.getByRole("button", { name: "Remove" }));

    expect(onClearContext).toHaveBeenCalledOnce();
  });

  it("moves focus to the input when the chip is removed", async () => {
    const user = userEvent.setup();
    function BarWithContext() {
      const [contextLine, setContextLine] = useState<LineRef | null>(chlorophyllLine);
      return (
        <AskBar
          classId={CLASS_ID}
          contextLine={contextLine}
          onClearContext={() => setContextLine(null)}
          onAsk={vi.fn()}
          classDoubtCount={0}
          onOpenClassDoubts={vi.fn()}
        />
      );
    }
    render(
      <ToastProvider>
        <BarWithContext />
      </ToastProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Remove" }));

    expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "Your doubt" }));
  });

  it.each(["Explain this simply", "Give me an example"])("asks “%s” in one tap", async (chip) => {
    const user = userEvent.setup();
    const onAsk = vi.fn();
    renderBar({ contextLine: chlorophyllLine, onAsk });

    await user.click(screen.getByRole("button", { name: chip }));

    expect(onAsk).toHaveBeenCalledWith(chip, "");
  });
});
