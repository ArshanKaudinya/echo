// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { NewCodeButton } from "./new-code-button";

const { callApi, refresh } = vi.hoisted(() => ({ callApi: vi.fn(), refresh: vi.fn() }));
vi.mock("@/app/call-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/app/call-api")>()),
  callApi,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.open = false;
  };
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const CLASS_ID = "7d1e2f3a-4b5c-4d6e-8f70-8192a3b4c5d6";

describe("NewCodeButton", () => {
  it("warns that the old code stops working before making a new one", async () => {
    const user = userEvent.setup();
    render(<NewCodeButton classId={CLASS_ID} />);

    await user.click(screen.getByRole("button", { name: "New code" }));

    const sheet = screen.getByRole("dialog", { name: "Make a new class code?" });
    expect(within(sheet).getByText("The old code stops working; students already in the class stay in.")).toBeDefined();
    await user.click(within(sheet).getByRole("button", { name: "Keep this code" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(callApi).not.toHaveBeenCalled();
  });

  it("makes a new code, shows it and refreshes the card", async () => {
    const user = userEvent.setup();
    callApi.mockResolvedValueOnce({
      ok: true,
      data: { class: { id: CLASS_ID, name: "Class 7-B", subject: "Science", code: "QX4M9T" } },
    });
    render(<NewCodeButton classId={CLASS_ID} />);

    await user.click(screen.getByRole("button", { name: "New code" }));
    await user.click(screen.getByRole("button", { name: "Make a new code" }));

    expect(callApi).toHaveBeenCalledWith(`/api/classes/${CLASS_ID}/code`, { method: "POST" }, expect.anything());
    const sheet = await screen.findByRole("dialog", { name: "Your new class code" });
    expect(within(sheet).getByText("QX4M9T")).toBeDefined();
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("keeps the old code and says why when the server refuses", async () => {
    const user = userEvent.setup();
    callApi.mockResolvedValueOnce({ ok: false, failure: { status: null, code: null, message: "You're offline." } });
    render(<NewCodeButton classId={CLASS_ID} />);

    await user.click(screen.getByRole("button", { name: "New code" }));
    await user.click(screen.getByRole("button", { name: "Make a new code" }));

    expect((await screen.findByRole("alert")).textContent).toBe("You're offline.");
    expect(refresh).not.toHaveBeenCalled();
  });
});
