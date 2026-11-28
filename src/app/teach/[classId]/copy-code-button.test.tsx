// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ui/toast";
import { CopyCodeButton } from "./copy-code-button";

afterEach(cleanup);

describe("CopyCodeButton", () => {
  it("copies the class code and says so", async () => {
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    render(
      <ToastProvider>
        <CopyCodeButton code="3XAM8H" />
      </ToastProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Copy code" }));

    expect(writeText).toHaveBeenCalledWith("3XAM8H");
    expect(screen.getByRole("status").textContent).toBe("Code copied.");
  });

  it("says when the browser refuses to copy", async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new DOMException("Denied", "NotAllowedError"));
    render(
      <ToastProvider>
        <CopyCodeButton code="3XAM8H" />
      </ToastProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Copy code" }));

    expect(screen.getByRole("status").textContent).toBe("Couldn't copy. Read the code out to your students instead.");
  });
});
