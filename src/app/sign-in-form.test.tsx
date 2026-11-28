// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SignInForm } from "./sign-in-form";

const refresh = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

afterEach(() => {
  cleanup();
  refresh.mockReset();
  vi.unstubAllGlobals();
});

describe("SignInForm", () => {
  it("signs in with the typed name and the picked role, then refreshes into the right home", async () => {
    const fetchMock = vi.fn(async () =>
      Response.json({ user: { userId: "00000000-0000-4000-8000-000000000001", name: "Ms. Verma", role: "teacher" } }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(<SignInForm nameMaxLength={60} />);

    await user.type(screen.getByRole("textbox", { name: "Your name" }), "Ms. Verma");
    await user.click(screen.getByRole("radio", { name: "Teacher" }));
    await user.click(screen.getByRole("button", { name: "Continue" }));

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/session",
      expect.objectContaining({ method: "POST", body: JSON.stringify({ name: "Ms. Verma", role: "teacher" }) }),
    );
    expect(refresh).toHaveBeenCalled();
  });

  it("starts as a student and shows the server's error while keeping the name", async () => {
    const fetchMock = vi.fn(async () =>
      Response.json({ error: { code: "invalid_request", message: "Enter your name." } }, { status: 400 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(<SignInForm nameMaxLength={60} />);

    expect((screen.getByRole("radio", { name: "Student" }) as HTMLInputElement).checked).toBe(true);
    await user.type(screen.getByRole("textbox", { name: "Your name" }), "Aarav");
    await user.click(screen.getByRole("button", { name: "Continue" }));

    expect((await screen.findByRole("alert")).textContent).toBe("Enter your name.");
    expect((screen.getByRole("textbox", { name: "Your name" }) as HTMLInputElement).value).toBe("Aarav");
    expect(refresh).not.toHaveBeenCalled();
  });
});
