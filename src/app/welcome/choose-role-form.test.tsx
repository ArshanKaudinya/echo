// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "@/i18n/i18n-provider";
import { ChooseRoleForm } from "./choose-role-form";

const router = vi.hoisted(() => ({ refresh: vi.fn(), replace: vi.fn() }));

vi.mock("next/navigation", () => ({ useRouter: () => router }));

afterEach(() => {
  cleanup();
  router.refresh.mockReset();
  router.replace.mockReset();
  vi.unstubAllGlobals();
});

describe("ChooseRoleForm", () => {
  it("starts as a student and explains what each role does", async () => {
    const user = userEvent.setup();
    render(<ChooseRoleForm />);

    expect((screen.getByRole("radio", { name: "Student" }) as HTMLInputElement).checked).toBe(true);
    expect(screen.getByText("Join with your class code")).toBeDefined();

    await user.click(screen.getByRole("radio", { name: "Teacher" }));

    expect(screen.getByText("Record classes and see where students got stuck")).toBeDefined();
    expect(screen.queryByText("Join with your class code")).toBeNull();
  });

  it("saves the picked role, then lets the home page route the new account", async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(<ChooseRoleForm />);

    await user.click(screen.getByRole("radio", { name: "Teacher" }));
    await user.click(screen.getByRole("button", { name: "Continue" }));

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/"));
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/me/role",
      expect.objectContaining({ method: "POST", body: JSON.stringify({ role: "teacher", appLanguage: "en" }) }),
    );
    expect(router.refresh).toHaveBeenCalled();
  });

  it("goes home when the account already has a role, as after choosing in another tab", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({ error: { code: "conflict", message: "Your account already has a role." } }, { status: 409 }),
      ),
    );
    const user = userEvent.setup();
    render(<ChooseRoleForm />);

    await user.click(screen.getByRole("button", { name: "Continue" }));

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/"));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows the server's error and stays on the page when saving fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({ error: { code: "internal", message: "Couldn't save your role. Please try again." } }, { status: 500 }),
      ),
    );
    const user = userEvent.setup();
    render(<ChooseRoleForm />);

    await user.click(screen.getByRole("button", { name: "Continue" }));

    expect((await screen.findByRole("alert")).textContent).toBe("Couldn't save your role. Please try again.");
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("asks in Hindi on the Hindi welcome page and sends the language with the role", async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(
      <I18nProvider language="hi">
        <ChooseRoleForm />
      </I18nProvider>,
    );

    await user.click(screen.getAllByRole("button").at(-1)!);

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/"));
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/me/role",
      expect.objectContaining({ body: JSON.stringify({ role: "student", appLanguage: "hi" }) }),
    );
  });
});
