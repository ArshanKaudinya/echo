// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ApiCall } from "@/app/call-api";
import type { TeacherClassDoubt, TeacherClassDoubtResponse } from "@/contracts/teacher";
import { ToastProvider } from "@/components/ui/toast";
import { ClassDoubtChecklist } from "./class-doubt-checklist";

const { callApi, refresh } = vi.hoisted(() => ({ callApi: vi.fn(), refresh: vi.fn() }));
vi.mock("@/app/call-api", () => ({ callApi }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function renderChecklist(doubts: TeacherClassDoubt[]) {
  return render(
    <ToastProvider>
      <ClassDoubtChecklist doubts={doubts} />
    </ToastProvider>,
  );
}

function checkboxNames(): string[] {
  return screen.getAllByRole("checkbox").map((box) => (box.closest("label")?.textContent ?? "").replace("✓", ""));
}

function checkbox(name: RegExp): HTMLInputElement {
  return screen.getByRole<HTMLInputElement>("checkbox", { name });
}

function deferredCall() {
  let settle: (call: ApiCall<TeacherClassDoubtResponse>) => void = () => {};
  callApi.mockReturnValueOnce(new Promise((resolve) => (settle = resolve)));
  return (call: ApiCall<TeacherClassDoubtResponse>) => settle(call);
}

describe("ClassDoubtChecklist", () => {
  it("lists doubts not yet taken up first, most voted first", () => {
    renderChecklist([
      { id: "d1", text: "What is an autotroph?", line: null, voteCount: 9, cleared: true, createdAt: "2026-01-01T00:00:00.000Z" },
      { id: "d2", text: "When do stomata close?", line: null, voteCount: 1, cleared: false, createdAt: "2026-01-01T00:00:00.000Z" },
      { id: "d3", text: "Why do leaves need sunlight?", line: null, voteCount: 14, cleared: false, createdAt: "2026-01-01T00:00:00.000Z" },
    ]);

    expect(checkboxNames()).toEqual([
      "Why do leaves need sunlight?14 votes",
      "When do stomata close?1 vote",
      "What is an autotroph?Taken up in class",
    ]);
  });

  it("moves a ticked doubt to the bottom before the server answers, then refreshes", async () => {
    const settle = deferredCall();
    renderChecklist([
      { id: "d1", text: "Why do leaves need sunlight?", line: null, voteCount: 14, cleared: false, createdAt: "2026-01-01T00:00:00.000Z" },
      { id: "d2", text: "When do stomata close?", line: null, voteCount: 8, cleared: false, createdAt: "2026-01-01T00:00:00.000Z" },
    ]);

    await userEvent.click(checkbox(/Why do leaves need sunlight\?/));

    expect(checkbox(/Why do leaves need sunlight\?/).checked).toBe(true);
    expect(checkboxNames()).toEqual(["When do stomata close?8 votes", "Why do leaves need sunlight?Taken up in class"]);
    expect(callApi).toHaveBeenCalledWith("/api/doubts/d1/cleared", { method: "PUT" }, expect.anything());

    settle({
      ok: true,
      data: { doubt: { id: "d1", text: "Why do leaves need sunlight?", line: null, voteCount: 14, cleared: true, createdAt: "2026-01-01T00:00:00.000Z" } },
    });
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
  });

  it("unticking a doubt taken up in class sends DELETE", async () => {
    const settle = deferredCall();
    renderChecklist([
      { id: "d7", text: "How does Cuscuta get food?", line: null, voteCount: 5, cleared: true, createdAt: "2026-01-01T00:00:00.000Z" },
    ]);

    await userEvent.click(checkbox(/How does Cuscuta get food\?/));

    expect(checkbox(/How does Cuscuta get food\?/).checked).toBe(false);
    expect(callApi).toHaveBeenCalledWith("/api/doubts/d7/cleared", { method: "DELETE" }, expect.anything());
    await act(async () =>
      settle({
        ok: true,
        data: { doubt: { id: "d7", text: "How does Cuscuta get food?", line: null, voteCount: 5, cleared: false, createdAt: "2026-01-01T00:00:00.000Z" } },
      }),
    );
  });

  it("puts the tick back and shows a toast when the server refuses", async () => {
    const settle = deferredCall();
    renderChecklist([
      { id: "d1", text: "Why do leaves need sunlight?", line: null, voteCount: 14, cleared: false, createdAt: "2026-01-01T00:00:00.000Z" },
    ]);

    await userEvent.click(checkbox(/Why do leaves need sunlight\?/));
    await act(async () => settle({ ok: false, failure: { status: null, code: null, message: "Couldn't reach Echo." } }));

    await waitFor(() => expect(checkbox(/Why do leaves need sunlight\?/).checked).toBe(false));
    expect(within(screen.getByRole("status")).getByText("Couldn’t update that doubt. Try again.")).toBeDefined();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("marks a doubt from the last day as new", () => {
    renderChecklist([
      { id: "d1", text: "Why is the leaf green?", line: null, voteCount: 2, cleared: false, createdAt: new Date().toISOString() },
    ]);

    expect(screen.getByRole("checkbox", { name: "Why is the leaf green? 2 votes · new" })).toBeDefined();
  });

  it("drops the new mark once a doubt is taken up in class", () => {
    renderChecklist([
      { id: "d1", text: "Why is the leaf green?", line: null, voteCount: 2, cleared: true, createdAt: new Date().toISOString() },
    ]);

    expect(screen.getByRole("checkbox", { name: "Why is the leaf green? Taken up in class" })).toBeDefined();
  });

  it("explains the empty list", () => {
    renderChecklist([]);

    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(screen.getByText(/Doubts students mark “still unclear” show up here/)).toBeDefined();
  });
});
