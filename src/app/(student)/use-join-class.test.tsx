// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ui/toast";
import { I18nProvider } from "@/i18n/i18n-provider";
import { useJoinClass } from "./use-join-class";

const router = vi.hoisted(() => ({ refresh: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

function wrapper({ children }: { children: ReactNode }) {
  return (
    <I18nProvider language="en">
      <ToastProvider>{children}</ToastProvider>
    </I18nProvider>
  );
}

function stubJoinReply() {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      Response.json({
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
}

describe("useJoinClass", () => {
  it("opens the joined class's page when no destination is given", async () => {
    stubJoinReply();
    const { result } = renderHook(() => useJoinClass(), { wrapper });

    act(() => result.current.join("3XAM8H"));

    await vi.waitFor(() => expect(router.replace).toHaveBeenCalledWith("/classes/00000000-0000-4000-8000-000000000001"), {
      timeout: 3000,
    });
  });

  it("opens the destination once joined", async () => {
    stubJoinReply();
    const { result } = renderHook(
      () => useJoinClass("/classes/00000000-0000-4000-8000-000000000001/lectures/00000000-0000-4000-8000-000000000002"),
      { wrapper },
    );

    act(() => result.current.join("3XAM8H"));

    await vi.waitFor(
      () =>
        expect(router.replace).toHaveBeenCalledWith(
          "/classes/00000000-0000-4000-8000-000000000001/lectures/00000000-0000-4000-8000-000000000002",
        ),
      { timeout: 3000 },
    );
  });

  it("reports a malformed code without calling Echo", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const { result } = renderHook(() => useJoinClass(), { wrapper });

    act(() => result.current.join("AB1"));

    expect(result.current.error).toBe("Class codes have 6 letters or numbers.");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
