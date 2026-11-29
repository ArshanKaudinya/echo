// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "@/i18n/i18n-provider";
import { ToastProvider } from "./ui/toast";
import { AccountMenu } from "./account-menu";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("AccountMenu", () => {
  it("shows the name's first letter on a trigger named after the person", () => {
    render(
      <ToastProvider>
        <AccountMenu name="aarav Sharma" role="student" />
      </ToastProvider>,
    );

    const trigger = screen.getByRole("button", { name: "Account, aarav Sharma" });
    expect(trigger.textContent).toContain("A");
    expect(trigger.getAttribute("aria-haspopup")).toBe("menu");
  });

  it("names the person and their role above Settings and Sign out", async () => {
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <AccountMenu name="Aarav Sharma" role="student" settingsHref="/settings" />
      </ToastProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Account, Aarav Sharma" }));

    expect(screen.getByText("Student")).toBeDefined();
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual(["Settings", "Sign out"]);
    expect(screen.getByRole("menuitem", { name: "Settings" }).getAttribute("href")).toBe("/settings");
  });

  it("offers only Sign out when there is no settings page", async () => {
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <AccountMenu name="Ms. Verma" role="teacher" />
      </ToastProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Account, Ms. Verma" }));

    expect(screen.getByText("Teacher")).toBeDefined();
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual(["Sign out"]);
  });

  it("speaks Hindi to a Hindi viewer", async () => {
    const user = userEvent.setup();
    render(
      <I18nProvider language="hi">
        <ToastProvider>
          <AccountMenu name="आरव" role="student" settingsHref="/settings" />
        </ToastProvider>
      </I18nProvider>,
    );

    await user.click(screen.getByRole("button", { name: "अकाउंट, आरव" }));

    expect(screen.getByText("स्टूडेंट")).toBeDefined();
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual(["सेटिंग्स", "साइन आउट"]);
  });

  it("signs out at once, with no confirmation, and reloads the sign-in page", async () => {
    const fetchMock = vi.fn(async () => Response.json({ success: true }));
    vi.stubGlobal("fetch", fetchMock);
    const assign = vi.fn();
    vi.stubGlobal("location", { origin: "http://localhost:3000", assign });
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <AccountMenu name="Ms. Verma" role="teacher" />
      </ToastProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Account, Ms. Verma" }));
    await user.click(screen.getByRole("menuitem", { name: "Sign out" }));

    await waitFor(() => expect(assign).toHaveBeenCalledWith(new URL("http://localhost:3000/")));
    expect(fetchMock).toHaveBeenCalledWith("/api/auth/sign-out", expect.objectContaining({ method: "POST" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("stays signed in and says so when the sign-out request fails", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("offline"))));
    const assign = vi.fn();
    vi.stubGlobal("location", { origin: "http://localhost:3000", assign });
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <AccountMenu name="Ms. Verma" role="teacher" />
      </ToastProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Account, Ms. Verma" }));
    await user.click(screen.getByRole("menuitem", { name: "Sign out" }));

    await waitFor(() =>
      expect(screen.getByRole("status").textContent).toBe("Couldn't sign out. Check your connection and try again."),
    );
    expect(assign).not.toHaveBeenCalled();
  });
});
