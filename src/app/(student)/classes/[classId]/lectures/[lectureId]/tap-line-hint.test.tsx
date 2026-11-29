// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TapLineHint } from "./tap-line-hint";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("TapLineHint", () => {
  it("shows on the first open", () => {
    render(<TapLineHint />);

    expect(screen.getByText("Tap a sentence to replay it or ask")).toBeTruthy();
  });

  it("goes away when dismissed and stays away on the next open", async () => {
    const user = userEvent.setup();
    const firstOpen = render(<TapLineHint />);

    await user.click(screen.getByRole("button", { name: "Got it" }));
    expect(screen.queryByText("Tap a sentence to replay it or ask")).toBeNull();
    firstOpen.unmount();

    render(<TapLineHint />);
    expect(screen.queryByText("Tap a sentence to replay it or ask")).toBeNull();
  });

  it("still dismisses when storage is unavailable, and shows again on the next open", async () => {
    const user = userEvent.setup();
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("Blocked", "SecurityError");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Blocked", "SecurityError");
    });
    const firstOpen = render(<TapLineHint />);

    await user.click(screen.getByRole("button", { name: "Got it" }));
    expect(screen.queryByText("Tap a sentence to replay it or ask")).toBeNull();
    firstOpen.unmount();

    render(<TapLineHint />);
    expect(screen.getByText("Tap a sentence to replay it or ask")).toBeTruthy();
  });
});
