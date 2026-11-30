// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ui/toast";
import { I18nProvider } from "@/i18n/i18n-provider";
import { JoinInvitedClassButton } from "./join-invited-class-button";

const router = vi.hoisted(() => ({ refresh: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("JoinInvitedClassButton", () => {
  it("takes focus without joining, so the student confirms first", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    render(
      <I18nProvider language="en">
        <ToastProvider>
          <JoinInvitedClassButton
            code="3XAM8H"
            destination="/classes/00000000-0000-4000-8000-000000000001"
          />
        </ToastProvider>
      </I18nProvider>,
    );

    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Join class" }),
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("joins the invited class with one tap, announces it, then opens it", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(200, {
        class: {
          id: "00000000-0000-4000-8000-000000000001",
          name: "Class 7-B",
          subject: "Science",
          code: "3XAM8H",
          teacherName: "Ms. Verma",
        },
        alreadyMember: false,
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
    render(
      <I18nProvider language="en">
        <ToastProvider>
          <JoinInvitedClassButton
            code="3XAM8H"
            destination="/classes/00000000-0000-4000-8000-000000000001"
          />
        </ToastProvider>
      </I18nProvider>,
    );

    await userEvent.click(screen.getByRole("button", { name: "Join class" }));

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/classes/join",
      expect.objectContaining({ body: '{"code":"3XAM8H"}' }),
    );
    expect(await screen.findByRole("status")).toHaveProperty(
      "textContent",
      "Joined Science · Class 7-B.",
    );
    await vi.waitFor(
      () =>
        expect(router.replace).toHaveBeenCalledWith(
          "/classes/00000000-0000-4000-8000-000000000001",
        ),
      { timeout: 3000 },
    );
  });

  it("says so in Hindi when the class was removed after the link was shared", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          jsonResponse(404, {
            error: { code: "not_found", message: "No class has that code." },
          }),
        ),
    );
    render(
      <I18nProvider language="hi">
        <ToastProvider>
          <JoinInvitedClassButton
            code="3XAM8H"
            destination="/classes/00000000-0000-4000-8000-000000000001"
          />
        </ToastProvider>
      </I18nProvider>,
    );

    await userEvent.click(
      screen.getByRole("button", { name: "क्लास जॉइन करें" }),
    );

    expect((await screen.findByRole("alert")).textContent).toBe(
      "इस कोड की कोई क्लास नहीं है। अपने टीचर से कोड जाँच लें।",
    );
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("lands on the lecture the invite named once the student has joined", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        jsonResponse(200, {
          class: {
            id: "00000000-0000-4000-8000-000000000001",
            name: "Class 11-B",
            subject: "Chemistry",
            code: "3XAM8H",
            teacherName: "Ms. Verma",
          },
          alreadyMember: false,
        }),
      ),
    );
    render(
      <I18nProvider language="en">
        <ToastProvider>
          <JoinInvitedClassButton
            code="3XAM8H"
            destination="/classes/00000000-0000-4000-8000-000000000001/lectures/00000000-0000-4000-8000-000000000002"
          />
        </ToastProvider>
      </I18nProvider>,
    );

    await userEvent.click(screen.getByRole("button", { name: "Join class" }));

    await vi.waitFor(
      () =>
        expect(router.replace).toHaveBeenCalledWith(
          "/classes/00000000-0000-4000-8000-000000000001/lectures/00000000-0000-4000-8000-000000000002",
        ),
      { timeout: 3000 },
    );
  });
});
