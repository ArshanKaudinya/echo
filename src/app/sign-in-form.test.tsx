// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "@/i18n/i18n-provider";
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
      expect.objectContaining({ method: "POST", body: JSON.stringify({ name: "Ms. Verma", role: "teacher", appLanguage: "en" }) }),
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

  it("lands a student on the lecture a teacher shared after signing in", async () => {
    stubSignedIn("student");
    const user = userEvent.setup();
    render(
      <SignInForm
        nameMaxLength={60}
        next="/classes/0b3c7d2e-8f41-4a6b-9c5d-2e1f0a9b8c7d/lectures/5a6b7c8d-1e2f-4a3b-8c4d-9e0f1a2b3c4d"
      />,
    );

    await user.type(screen.getByRole("textbox", { name: "Your name" }), "Aarav");
    await user.click(screen.getByRole("button", { name: "Continue" }));

    expect(router.replace).toHaveBeenCalledWith(
      "/classes/0b3c7d2e-8f41-4a6b-9c5d-2e1f0a9b8c7d/lectures/5a6b7c8d-1e2f-4a3b-8c4d-9e0f1a2b3c4d",
    );
  });

  it("asks in Hindi on the Hindi screen and starts the new account in Hindi", async () => {
    const fetchMock = stubSignedIn("student");
    const user = userEvent.setup();
    render(
      <I18nProvider language="hi">
        <SignInForm nameMaxLength={60} next={null} />
      </I18nProvider>,
    );

    await user.type(screen.getByRole("textbox", { name: "आपका नाम" }), "आरव");
    await user.click(screen.getByRole("button", { name: "आगे बढ़ें" }));

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/session",
      expect.objectContaining({ body: JSON.stringify({ name: "आरव", role: "student", appLanguage: "hi" }) }),
    );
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
