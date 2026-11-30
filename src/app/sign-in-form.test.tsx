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

function stubFetch(reply: () => Response) {
  const fetchMock = vi.fn(async () => reply());
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function signedInReply() {
  return Response.json({ token: "token", user: { id: "00000000-0000-4000-8000-000000000001", name: "Aarav" } });
}

function sentBody(fetchMock: ReturnType<typeof stubFetch>): unknown {
  const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
  return JSON.parse(String(init.body));
}

describe("SignInForm", () => {
  it("signs in with email and password, then lets the server pick the home", async () => {
    const fetchMock = stubFetch(signedInReply);
    const user = userEvent.setup();
    render(<SignInForm nameMaxLength={60} minPasswordLength={8} next={null} />);

    await user.type(screen.getByRole("textbox", { name: "Email" }), "verma@school.in");
    await user.type(screen.getByLabelText("Password"), "chalk-and-board");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(fetchMock).toHaveBeenCalledWith("/api/auth/sign-in/email", expect.objectContaining({ method: "POST" }));
    expect(sentBody(fetchMock)).toEqual({ email: "verma@school.in", password: "chalk-and-board", rememberMe: true });
    expect(router.replace).toHaveBeenCalledWith("/");
    expect(router.refresh).toHaveBeenCalled();
  });

  it("goes back to the join link it arrived from after signing in", async () => {
    stubFetch(signedInReply);
    const user = userEvent.setup();
    render(<SignInForm nameMaxLength={60} minPasswordLength={8} next="/join?code=AB12CD" />);

    await user.click(screen.getByRole("radio", { name: "Sign in" }));
    await user.type(screen.getByRole("textbox", { name: "Email" }), "aarav@school.in");
    await user.type(screen.getByLabelText("Password"), "notebook-42");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(router.replace).toHaveBeenCalledWith("/join?code=AB12CD");
  });

  it("creates a teacher account with the name, email, password and role typed", async () => {
    const fetchMock = stubFetch(signedInReply);
    const user = userEvent.setup();
    render(<SignInForm nameMaxLength={60} minPasswordLength={8} next={null} />);

    await user.click(screen.getByRole("radio", { name: "Create account" }));
    await user.type(screen.getByRole("textbox", { name: "Your name" }), "Ms. Verma");
    await user.type(screen.getByRole("textbox", { name: "Email" }), "verma@school.in");
    await user.type(screen.getByLabelText("Password"), "chalk-and-board");
    await user.click(screen.getByRole("radio", { name: "Teacher" }));
    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect(fetchMock).toHaveBeenCalledWith("/api/auth/sign-up/email", expect.objectContaining({ method: "POST" }));
    expect(sentBody(fetchMock)).toEqual({
      name: "Ms. Verma",
      email: "verma@school.in",
      password: "chalk-and-board",
      role: "teacher",
      appLanguage: "en",
    });
    expect(router.replace).toHaveBeenCalledWith("/");
    expect(router.refresh).toHaveBeenCalled();
  });

  it("creates a student account in Hindi from the Hindi sign-in page", async () => {
    const fetchMock = stubFetch(signedInReply);
    const user = userEvent.setup();
    render(
      <I18nProvider language="hi">
        <SignInForm nameMaxLength={60} minPasswordLength={8} next={null} />
      </I18nProvider>,
    );

    await user.click(screen.getByRole("radio", { name: "अकाउंट बनाएँ" }));
    expect((screen.getByRole("radio", { name: "स्टूडेंट" }) as HTMLInputElement).checked).toBe(true);
    await user.type(screen.getByRole("textbox", { name: "आपका नाम" }), "आरव");
    await user.type(screen.getByRole("textbox", { name: "ईमेल" }), "aarav@school.in");
    await user.type(screen.getByLabelText("पासवर्ड"), "notebook-42");
    await user.click(screen.getByRole("button", { name: "अकाउंट बनाएँ" }));

    expect(sentBody(fetchMock)).toEqual({
      name: "आरव",
      email: "aarav@school.in",
      password: "notebook-42",
      role: "student",
      appLanguage: "hi",
    });
  });

  it("asks for a name and gives the password hint only when creating an account", async () => {
    const user = userEvent.setup();
    render(<SignInForm nameMaxLength={60} minPasswordLength={8} next={null} />);

    expect(screen.queryByRole("textbox", { name: "Your name" })).toBeNull();
    expect(screen.queryByText("At least 8 characters.")).toBeNull();
    expect(screen.getByLabelText("Password").getAttribute("autocomplete")).toBe("current-password");

    await user.click(screen.getByRole("radio", { name: "Create account" }));

    expect(screen.getByRole("textbox", { name: "Your name" })).toBeDefined();
    expect(screen.getByLabelText("Password").getAttribute("autocomplete")).toBe("new-password");
    expect(screen.getByRole("textbox", { name: "Email" }).getAttribute("aria-describedby")).toBeNull();
    const hintId = screen.getByLabelText("Password").getAttribute("aria-describedby");
    expect(hintId && document.getElementById(hintId)?.textContent).toBe("At least 8 characters.");
  });

  it("keeps focus on the mode switch and keeps the typed email when switching modes", async () => {
    const user = userEvent.setup();
    render(<SignInForm nameMaxLength={60} minPasswordLength={8} next={null} />);

    await user.type(screen.getByRole("textbox", { name: "Email" }), "aarav@school.in");
    await user.click(screen.getByRole("radio", { name: "Create account" }));

    expect(document.activeElement).toBe(screen.getByRole("radio", { name: "Create account" }));
    expect((screen.getByRole("textbox", { name: "Email" }) as HTMLInputElement).value).toBe("aarav@school.in");
  });

  it("explains a wrong password, marks the password field and moves focus to it", async () => {
    stubFetch(() =>
      Response.json({ code: "INVALID_EMAIL_OR_PASSWORD", message: "Invalid email or password" }, { status: 401 }),
    );
    const user = userEvent.setup();
    render(<SignInForm nameMaxLength={60} minPasswordLength={8} next={null} />);

    await user.type(screen.getByRole("textbox", { name: "Email" }), "aarav@school.in");
    await user.type(screen.getByLabelText("Password"), "wrong-guess");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe("That email and password don't match an account.");
    const password = screen.getByLabelText("Password");
    expect(document.activeElement).toBe(password);
    expect(password.getAttribute("aria-invalid")).toBe("true");
    expect(password.getAttribute("aria-describedby")).toBe(alert.id);
    expect((screen.getByRole("textbox", { name: "Email" }) as HTMLInputElement).value).toBe("aarav@school.in");
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("hides a sign-in error after switching to Create account", async () => {
    stubFetch(() =>
      Response.json({ code: "INVALID_EMAIL_OR_PASSWORD", message: "Invalid email or password" }, { status: 401 }),
    );
    const user = userEvent.setup();
    render(<SignInForm nameMaxLength={60} minPasswordLength={8} next={null} />);

    await user.type(screen.getByRole("textbox", { name: "Email" }), "aarav@school.in");
    await user.type(screen.getByLabelText("Password"), "wrong-guess");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    await screen.findByRole("alert");
    await user.click(screen.getByRole("radio", { name: "Create account" }));

    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByLabelText("Password").getAttribute("aria-invalid")).toBeNull();
  });

  it("says when the email already has an account and moves focus to the email", async () => {
    stubFetch(() =>
      Response.json({ code: "USER_ALREADY_EXISTS", message: "User already exists" }, { status: 422 }),
    );
    const user = userEvent.setup();
    render(<SignInForm nameMaxLength={60} minPasswordLength={8} next={null} />);

    await user.click(screen.getByRole("radio", { name: "Create account" }));
    await user.type(screen.getByRole("textbox", { name: "Your name" }), "Aarav");
    await user.type(screen.getByRole("textbox", { name: "Email" }), "aarav@school.in");
    await user.type(screen.getByLabelText("Password"), "notebook-42");
    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect((await screen.findByRole("alert")).textContent).toBe(
      "An account with this email already exists. Sign in instead.",
    );
    const email = screen.getByRole("textbox", { name: "Email" });
    expect(document.activeElement).toBe(email);
    expect(email.getAttribute("aria-invalid")).toBe("true");
    expect((screen.getByRole("textbox", { name: "Your name" }) as HTMLInputElement).value).toBe("Aarav");
  });

  it("names the minimum length when the server finds the password too short", async () => {
    stubFetch(() => Response.json({ code: "PASSWORD_TOO_SHORT", message: "Password too short" }, { status: 400 }));
    const user = userEvent.setup();
    render(<SignInForm nameMaxLength={60} minPasswordLength={8} next={null} />);

    await user.click(screen.getByRole("radio", { name: "Create account" }));
    await user.type(screen.getByRole("textbox", { name: "Your name" }), "Aarav");
    await user.type(screen.getByRole("textbox", { name: "Email" }), "aarav@school.in");
    await user.type(screen.getByLabelText("Password"), "12345678");
    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect((await screen.findByRole("alert")).textContent).toBe("Use a password of at least 8 characters.");
    expect(document.activeElement).toBe(screen.getByLabelText("Password"));
  });

  it("asks to wait after too many tries, without blaming a field", async () => {
    stubFetch(() => new Response(null, { status: 429 }));
    const user = userEvent.setup();
    render(<SignInForm nameMaxLength={60} minPasswordLength={8} next={null} />);

    await user.type(screen.getByRole("textbox", { name: "Email" }), "aarav@school.in");
    await user.type(screen.getByLabelText("Password"), "notebook-42");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect((await screen.findByRole("alert")).textContent).toBe("Too many tries. Wait a minute and try again.");
    expect(screen.getByRole("textbox", { name: "Email" }).getAttribute("aria-invalid")).toBeNull();
    expect(screen.getByLabelText("Password").getAttribute("aria-invalid")).toBeNull();
  });

  it("opens on Create account for a join link, with Sign in one tap away", () => {
    render(<SignInForm nameMaxLength={60} minPasswordLength={8} next="/join?code=AB12CD" />);

    expect((screen.getByRole("radio", { name: "Create account" }) as HTMLInputElement).checked).toBe(true);
    expect((screen.getByRole("radio", { name: "Sign in" }) as HTMLInputElement).checked).toBe(false);
    expect((screen.getByRole("radio", { name: "Student" }) as HTMLInputElement).checked).toBe(true);
    expect(screen.getByRole("button", { name: "Create account" })).toBeDefined();
  });

  it("opens on Sign in for a lecture link", () => {
    render(
      <SignInForm
        nameMaxLength={60}
        minPasswordLength={8}
        next="/classes/0b3c7d2e-8f41-4a6b-9c5d-2e1f0a9b8c7d/lectures/5a6b7c8d-1e2f-4a3b-8c4d-9e0f1a2b3c4d"
      />,
    );

    expect((screen.getByRole("radio", { name: "Sign in" }) as HTMLInputElement).checked).toBe(true);
  });

  it("creates the account and returns to the join link with its destination", async () => {
    stubFetch(signedInReply);
    const user = userEvent.setup();
    render(
      <SignInForm
        nameMaxLength={60}
        minPasswordLength={8}
        next="/join?code=AB12CD&next=/classes/0b3c7d2e-8f41-4a6b-9c5d-2e1f0a9b8c7d"
      />,
    );

    await user.type(screen.getByRole("textbox", { name: "Your name" }), "Aarav");
    await user.type(screen.getByRole("textbox", { name: "Email" }), "aarav@school.in");
    await user.type(screen.getByLabelText("Password"), "notebook-42");
    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect(router.replace).toHaveBeenCalledWith("/join?code=AB12CD&next=/classes/0b3c7d2e-8f41-4a6b-9c5d-2e1f0a9b8c7d");
  });

  it("shows and hides the password with a toggle button", async () => {
    const user = userEvent.setup();
    render(<SignInForm nameMaxLength={60} minPasswordLength={8} next={null} />);
    const password = screen.getByLabelText("Password");
    await user.type(password, "notebook-42");

    const show = screen.getByRole("button", { name: "Show password" });
    expect(show.getAttribute("aria-pressed")).toBe("false");
    expect(password.getAttribute("type")).toBe("password");

    await user.click(show);

    const hide = screen.getByRole("button", { name: "Hide password" });
    expect(hide.getAttribute("aria-pressed")).toBe("true");
    expect(password.getAttribute("type")).toBe("text");
    expect((password as HTMLInputElement).value).toBe("notebook-42");

    await user.click(hide);

    expect(password.getAttribute("type")).toBe("password");
  });

  it("names the password toggle in Hindi", () => {
    render(
      <I18nProvider language="hi">
        <SignInForm nameMaxLength={60} minPasswordLength={8} next={null} />
      </I18nProvider>,
    );

    expect(screen.getByRole("button", { name: "पासवर्ड दिखाएँ" }).getAttribute("aria-pressed")).toBe("false");
  });
});
