// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "@/i18n/i18n-provider";
import { AccountMenu } from "./account-menu";

const router = vi.hoisted(() => ({ refresh: vi.fn(), replace: vi.fn() }));

vi.mock("next/navigation", () => ({ useRouter: () => router }));

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.removeAttribute("open");
  };
});

afterEach(() => {
  cleanup();
  router.refresh.mockReset();
  router.replace.mockReset();
  vi.unstubAllGlobals();
});

describe("AccountMenu", () => {
  it("shows the name's first letter on a trigger named after the person", () => {
    render(<AccountMenu name="aarav Sharma" role="student" />);

    const trigger = screen.getByRole("button", { name: "Account, aarav Sharma" });
    expect(trigger.textContent).toContain("A");
    expect(trigger.getAttribute("aria-haspopup")).toBe("menu");
  });

  it("names the person and their role above Settings and Sign out", async () => {
    const user = userEvent.setup();
    render(<AccountMenu name="Aarav Sharma" role="student" settingsHref="/settings" />);

    await user.click(screen.getByRole("button", { name: "Account, Aarav Sharma" }));

    expect(screen.getByText("Student")).toBeDefined();
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual(["Settings", "Sign out"]);
    expect(screen.getByRole("menuitem", { name: "Settings" }).getAttribute("href")).toBe("/settings");
  });

  it("offers only Sign out when there is no settings page", async () => {
    const user = userEvent.setup();
    render(<AccountMenu name="Ms. Verma" role="teacher" />);

    await user.click(screen.getByRole("button", { name: "Account, Ms. Verma" }));

    expect(screen.getByText("Teacher")).toBeDefined();
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual(["Sign out"]);
  });

  it("speaks Hindi to a Hindi viewer", async () => {
    const user = userEvent.setup();
    render(
      <I18nProvider language="hi">
        <AccountMenu name="आरव" role="student" settingsHref="/settings" />
      </I18nProvider>,
    );

    await user.click(screen.getByRole("button", { name: "अकाउंट, आरव" }));

    expect(screen.getByText("स्टूडेंट")).toBeDefined();
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual(["सेटिंग्स", "साइन आउट"]);
  });

  it("asks before signing out, then ends the session and goes to sign-in", async () => {
    const fetchMock = vi.fn(async () => Response.json(null));
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(<AccountMenu name="Ms. Verma" role="teacher" />);

    await user.click(screen.getByRole("button", { name: "Account, Ms. Verma" }));
    await user.click(screen.getByRole("menuitem", { name: "Sign out" }));

    const sheet = screen.getByRole("dialog", { name: "Sign out of Echo?" });
    expect(sheet.textContent).toContain("signing in again creates a new account without your classes");
    expect(fetchMock).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Sign out" }));

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/"));
    expect(fetchMock).toHaveBeenCalledWith("/api/session", expect.objectContaining({ method: "DELETE" }));
    expect(router.refresh).toHaveBeenCalled();
  });

  it("stays signed in when the confirmation is cancelled", async () => {
    const fetchMock = vi.fn(async () => Response.json(null));
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(<AccountMenu name="Aarav" role="student" />);

    await user.click(screen.getByRole("button", { name: "Account, Aarav" }));
    await user.click(screen.getByRole("menuitem", { name: "Sign out" }));
    await user.click(screen.getByRole("button", { name: "Stay signed in" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
