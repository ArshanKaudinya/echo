// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ui/toast";
import { I18nProvider } from "@/i18n/i18n-provider";
import { LeaveClassButton } from "./leave-class-button";

const router = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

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

function renderButton() {
  return render(
    <I18nProvider language="en">
      <ToastProvider>
        <LeaveClassButton joinedClass={{ id: "00000000-0000-4000-8000-000000000001", name: "Class 7-B" }} />
      </ToastProvider>
    </I18nProvider>,
  );
}

describe("LeaveClassButton", () => {
  it("asks for confirmation and says what leaving costs, without calling Echo", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    renderButton();

    await userEvent.click(screen.getByRole("button", { name: "Leave Class 7-B" }));

    expect(screen.getByRole("dialog", { name: "Leave Class 7-B?" })).toBeTruthy();
    expect(
      screen.getByText("You'll stop seeing its lectures. Your doubts stay with the class, without your name."),
    ).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("stays in the class when the student cancels", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    renderButton();

    await userEvent.click(screen.getByRole("button", { name: "Leave Class 7-B" }));
    await userEvent.click(screen.getByRole("button", { name: "Stay in class" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("leaves on confirm, announces it and refreshes", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);
    renderButton();

    await userEvent.click(screen.getByRole("button", { name: "Leave Class 7-B" }));
    await userEvent.click(screen.getByRole("button", { name: "Leave class" }));

    expect(await screen.findByRole("status")).toHaveProperty("textContent", "Left Class 7-B.");
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/classes/00000000-0000-4000-8000-000000000001/membership",
      expect.objectContaining({ method: "DELETE" }),
    );
    expect(router.refresh).toHaveBeenCalledOnce();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("keeps the confirmation open and says so when leaving fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          new Response(JSON.stringify({ error: { code: "internal", message: "Something went wrong." } }), {
            status: 500,
            headers: { "Content-Type": "application/json" },
          }),
        ),
    );
    renderButton();

    await userEvent.click(screen.getByRole("button", { name: "Leave Class 7-B" }));
    await userEvent.click(screen.getByRole("button", { name: "Leave class" }));

    expect(await screen.findByRole("status")).toHaveProperty("textContent", "Couldn't leave the class. Try again.");
    expect(screen.getByRole("dialog", { name: "Leave Class 7-B?" })).toBeTruthy();
    expect(router.refresh).not.toHaveBeenCalled();
  });

  it("says the student is offline when the request never reaches Echo", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    renderButton();

    await userEvent.click(screen.getByRole("button", { name: "Leave Class 7-B" }));
    await userEvent.click(screen.getByRole("button", { name: "Leave class" }));

    expect(await screen.findByRole("status")).toHaveProperty(
      "textContent",
      "You're offline. Try again when you're back online.",
    );
    expect(router.refresh).not.toHaveBeenCalled();
  });
});
