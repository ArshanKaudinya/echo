// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ui/toast";
import { I18nProvider } from "@/i18n/i18n-provider";
import { JoinClassForm } from "./join-class-form";

const router = vi.hoisted(() => ({ refresh: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function renderForm(onJoined?: () => void) {
  return render(
    <I18nProvider language="en">
      <ToastProvider>
        <JoinClassForm onJoined={onJoined} />
      </ToastProvider>
    </I18nProvider>,
  );
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

const joinedClass = {
  class: {
    id: "00000000-0000-4000-8000-000000000001",
    name: "Class 7-B",
    subject: "Science",
    code: "3XAM8H",
    teacherName: "Ms. Verma",
  },
  alreadyMember: false,
};

describe("JoinClassForm", () => {
  it("uppercases the code as it is typed", async () => {
    renderForm();

    await userEvent.type(screen.getByRole("textbox", { name: "Class code" }), "3xam8h");

    expect(screen.getByRole("textbox", { name: "Class code" })).toHaveProperty("value", "3XAM8H");
  });

  it("joins with the uppercased code, announces the class and refreshes", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, joinedClass));
    vi.stubGlobal("fetch", fetchMock);
    const onJoined = vi.fn();
    renderForm(onJoined);

    await userEvent.type(screen.getByRole("textbox", { name: "Class code" }), "3xam8h");
    await userEvent.click(screen.getByRole("button", { name: "Join" }));

    expect(await screen.findByRole("status")).toHaveProperty("textContent", "Joined Class 7-B.");
    expect(fetchMock).toHaveBeenCalledWith("/api/classes/join", expect.objectContaining({ body: '{"code":"3XAM8H"}' }));
    expect(router.refresh).toHaveBeenCalledOnce();
    expect(onJoined).toHaveBeenCalledOnce();
    expect(screen.getByRole("textbox", { name: "Class code" })).toHaveProperty("value", "");
  });

  it("explains a malformed code without calling Echo", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    renderForm();

    await userEvent.type(screen.getByRole("textbox", { name: "Class code" }), "AB1");
    await userEvent.click(screen.getByRole("button", { name: "Join" }));

    expect(screen.getByRole("alert").textContent).toBe("Class codes have 6 letters or numbers.");
    expect(screen.getByRole("textbox", { name: "Class code" }).getAttribute("aria-invalid")).toBe("true");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("says no class has the code when Echo answers 404", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(jsonResponse(404, { error: { code: "not_found", message: "No class has that code." } })),
    );
    const onJoined = vi.fn();
    renderForm(onJoined);

    await userEvent.type(screen.getByRole("textbox", { name: "Class code" }), "ZZZZZZ");
    await userEvent.click(screen.getByRole("button", { name: "Join" }));

    expect((await screen.findByRole("alert")).textContent).toBe("No class has that code. Check it with your teacher.");
    expect(onJoined).not.toHaveBeenCalled();
    expect(router.refresh).not.toHaveBeenCalled();
  });

  it("says the student is offline when the request never reaches Echo", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    renderForm();

    await userEvent.type(screen.getByRole("textbox", { name: "Class code" }), "3XAM8H");
    await userEvent.click(screen.getByRole("button", { name: "Join" }));

    expect((await screen.findByRole("alert")).textContent).toBe("You're offline. Try again when you're back online.");
    expect(screen.getByRole("textbox", { name: "Class code" })).toHaveProperty("value", "3XAM8H");
  });
});
