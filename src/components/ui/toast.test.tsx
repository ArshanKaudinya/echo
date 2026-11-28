// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TOAST_MS } from "@/contracts/enums";
import { ToastProvider, useToast } from "./toast";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function ToastButton({ message }: { message: string }) {
  const show = useToast();
  return (
    <button type="button" onClick={() => show(message)}>
      {message}
    </button>
  );
}

describe("ToastProvider", () => {
  it("keeps one empty status region in the page before any toast", () => {
    render(<ToastProvider>page</ToastProvider>);

    expect(screen.getByRole("status").textContent).toBe("");
  });

  it("shows the message in the status region without moving focus", () => {
    render(
      <ToastProvider>
        <ToastButton message="Link copied" />
      </ToastProvider>,
    );
    const button = screen.getByRole("button", { name: "Link copied" });
    button.focus();

    fireEvent.click(button);

    expect(screen.getByRole("status").textContent).toBe("Link copied");
    expect(document.activeElement).toBe(button);
  });

  it("replaces the current toast and restarts its timer", () => {
    render(
      <ToastProvider>
        <ToastButton message="Link copied" />
        <ToastButton message="Doubt posted" />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Link copied" }));
    act(() => vi.advanceTimersByTime(TOAST_MS - 100));

    fireEvent.click(screen.getByRole("button", { name: "Doubt posted" }));
    act(() => vi.advanceTimersByTime(200));

    expect(screen.getByRole("status").textContent).toBe("Doubt posted");
  });

  it("hides the toast after TOAST_MS", () => {
    render(
      <ToastProvider>
        <ToastButton message="Link copied" />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Link copied" }));

    act(() => vi.advanceTimersByTime(TOAST_MS - 1));
    expect(screen.getByRole("status").textContent).toBe("Link copied");

    act(() => vi.advanceTimersByTime(1));
    expect(screen.getByRole("status").textContent).toBe("");
  });
});
