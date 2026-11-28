// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SignInForm } from "./sign-in-form";

const router = vi.hoisted(() => ({ refresh: vi.fn(), replace: vi.fn() }));

vi.mock("next/navigation", () => ({ useRouter: () => router }));

afterEach(() => {
  cleanup();
  router.refresh.mockReset();
  router.replace.mockReset();
  vi.unstubAllGlobals();
});

function stubSignedIn(role: "teacher" | "student") {
  const fetchMock = vi.fn(async () =>
    Response.json({ user: { userId: "00000000-0000-4000-8000-000000000001", name: "Aarav", role } }),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("SignInForm", () => {
  it("signs in with the typed name and the picked role, then lets the server pick the home", async () => {
    const fetchMock = stubSignedIn("teacher");
    const user = userEvent.setup();
    render(<SignInForm nameMaxLength={60} next={null} />);

    await user.type(screen.getByRole("textbox", { name: "Your name" }), "Ms. Verma");
    await user.click(screen.getByRole("radio", { name: "Teacher" }));
    await user.click(screen.getByRole("button", { name: "Continue" }));

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/session",
      expect.objectContaining({ method: "POST", body: JSON.stringify({ name: "Ms. Verma", role: "teacher" }) }),
    );
    expect(router.replace).toHaveBeenCalledWith("/");
    expect(router.refresh).toHaveBeenCalled();
  });

  it("starts as a student when arriving from a join link, and goes back to it after signing in", async () => {
    stubSignedIn("student");
    const user = userEvent.setup();
    render(<SignInForm nameMaxLength={60} next="/join?code=AB12CD" />);

    expect((screen.getByRole("radio", { name: "Student" }) as HTMLInputElement).checked).toBe(true);
    await user.type(screen.getByRole("textbox", { name: "Your name" }), "Aarav");
    await user.click(screen.getByRole("button", { name: "Continue" }));

    expect(router.replace).toHaveBeenCalledWith("/join?code=AB12CD");
    expect(router.refresh).toHaveBeenCalled();
  });

  it("sends a teacher home even when arriving from a join link", async () => {
    stubSignedIn("teacher");
    const user = userEvent.setup();
    render(<SignInForm nameMaxLength={60} next="/join?code=AB12CD" />);

    await user.type(screen.getByRole("textbox", { name: "Your name" }), "Ms. Verma");
    await user.click(screen.getByRole("radio", { name: "Teacher" }));
    await user.click(screen.getByRole("button", { name: "Continue" }));

    expect(router.replace).toHaveBeenCalledWith("/");
  });

  it("explains what each role does", async () => {
    const user = userEvent.setup();
    render(<SignInForm nameMaxLength={60} next={null} />);

    expect(screen.getByText("Join with your class code")).toBeTruthy();
    await user.click(screen.getByRole("radio", { name: "Teacher" }));

    expect(screen.getByText("Record classes and see where students got stuck")).toBeTruthy();
    expect(screen.queryByText("Join with your class code")).toBeNull();
  });

  it("starts as a student and shows the server's error while keeping the name", async () => {
    const fetchMock = vi.fn(async () =>
      Response.json({ error: { code: "invalid_request", message: "Enter your name." } }, { status: 400 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(<SignInForm nameMaxLength={60} next={null} />);

    expect((screen.getByRole("radio", { name: "Student" }) as HTMLInputElement).checked).toBe(true);
    await user.type(screen.getByRole("textbox", { name: "Your name" }), "Aarav");
    await user.click(screen.getByRole("button", { name: "Continue" }));

    expect((await screen.findByRole("alert")).textContent).toBe("Enter your name.");
    expect((screen.getByRole("textbox", { name: "Your name" }) as HTMLInputElement).value).toBe("Aarav");
    expect(router.replace).not.toHaveBeenCalled();
    expect(router.refresh).not.toHaveBeenCalled();
  });
});
