// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ui/toast";
import { ShareInviteButton } from "./share-invite-button";

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(navigator, "share");
});

function renderButton() {
  return render(
    <ToastProvider>
      <ShareInviteButton code="3XAM8H" />
    </ToastProvider>,
  );
}

describe("ShareInviteButton", () => {
  it("opens the system share sheet with the join link when the browser has one", async () => {
    const user = userEvent.setup();
    const share = vi.fn(async () => {});
    Object.defineProperty(navigator, "share", { value: share, configurable: true });
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    renderButton();

    await user.click(screen.getByRole("button", { name: "Share invite link" }));

    expect(share).toHaveBeenCalledWith({ url: `${location.origin}/join?code=3XAM8H` });
    expect(writeText).not.toHaveBeenCalled();
  });

  it("copies the join link and says so when the browser can't share", async () => {
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    renderButton();

    await user.click(screen.getByRole("button", { name: "Share invite link" }));

    expect(writeText).toHaveBeenCalledWith(`${location.origin}/join?code=3XAM8H`);
    expect(screen.getByRole("status").textContent).toBe("Invite link copied.");
  });

  it("does nothing more when the teacher closes the share sheet", async () => {
    const user = userEvent.setup();
    const share = vi.fn(async () => {
      throw new DOMException("Share canceled", "AbortError");
    });
    Object.defineProperty(navigator, "share", { value: share, configurable: true });
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    renderButton();

    await user.click(screen.getByRole("button", { name: "Share invite link" }));

    expect(writeText).not.toHaveBeenCalled();
    expect(screen.getByRole("status").textContent).toBe("");
  });

  it("says when the link could not be copied either", async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new DOMException("Denied", "NotAllowedError"));
    renderButton();

    await user.click(screen.getByRole("button", { name: "Share invite link" }));

    expect(screen.getByRole("status").textContent).toBe(
      "Couldn't copy the link. Show the code to your students instead.",
    );
  });
});
