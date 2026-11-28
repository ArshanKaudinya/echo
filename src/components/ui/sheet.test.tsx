// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { Sheet } from "./sheet";

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    if (!this.hasAttribute("open")) return;
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  };
  document.addEventListener("keydown", (event) => {
    const dialog = document.querySelector("dialog[open]");
    if (event.key !== "Escape" || !(dialog instanceof HTMLDialogElement)) return;
    if (dialog.dispatchEvent(new Event("cancel", { cancelable: true }))) dialog.close();
  });
});

afterEach(cleanup);

function SheetWithOpener({ onOpenChange = () => {} }: { onOpenChange?: (open: boolean) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open doubt
      </button>
      <Sheet
        open={open}
        onOpenChange={(next) => {
          onOpenChange(next);
          setOpen(next);
        }}
        labelledBy="doubt-title"
        maxHeight="86vh"
        closeLabel="Close"
      >
        <h2 id="doubt-title">Why is the sky blue?</h2>
        <button type="button">Got it</button>
      </Sheet>
    </>
  );
}

describe("Sheet", () => {
  it("opens as a dialog named by its title and focuses the first control inside", async () => {
    const user = userEvent.setup();
    render(<SheetWithOpener />);

    await user.click(screen.getByRole("button", { name: "Open doubt" }));

    expect(screen.getByRole("dialog", { name: "Why is the sky blue?" })).toHaveProperty("open", true);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Got it" }));
  });

  it("focuses the sheet itself when nothing inside can take focus", () => {
    render(
      <Sheet open onOpenChange={() => {}} label="Class doubts" maxHeight="80vh" closeLabel="Close">
        <p>No doubts yet</p>
      </Sheet>,
    );

    expect(document.activeElement).toBe(screen.getByRole("dialog", { name: "Class doubts" }));
  });

  it("closes on Escape, reports it to the owner and returns focus to the opener", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(<SheetWithOpener onOpenChange={onOpenChange} />);
    await user.click(screen.getByRole("button", { name: "Open doubt" }));

    await user.keyboard("{Escape}");

    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Open doubt" }));
  });

  it("closes when the scrim is tapped", async () => {
    const user = userEvent.setup();
    render(<SheetWithOpener />);
    await user.click(screen.getByRole("button", { name: "Open doubt" }));

    await user.click(screen.getByRole("dialog"));

    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("stays open when content inside the sheet is tapped", async () => {
    const user = userEvent.setup();
    render(<SheetWithOpener />);
    await user.click(screen.getByRole("button", { name: "Open doubt" }));

    await user.click(screen.getByRole("heading", { name: "Why is the sky blue?" }));

    expect(screen.getByRole("dialog")).toHaveProperty("open", true);
  });

  it("closes from the labelled ✕ button", async () => {
    const user = userEvent.setup();
    render(<SheetWithOpener />);
    await user.click(screen.getByRole("button", { name: "Open doubt" }));

    await user.click(screen.getByRole("button", { name: "Close" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Open doubt" }));
  });
});
