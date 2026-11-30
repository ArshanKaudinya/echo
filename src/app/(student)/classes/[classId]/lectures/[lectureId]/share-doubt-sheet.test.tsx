// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { ApiCall } from "@/app/call-api";
import type { MyQuestion, MyQuestionResponse } from "@/contracts/student";
import { ShareDoubtSheet } from "./share-doubt-sheet";

const events: string[] = [];
const refresh = vi.fn(() => events.push("refresh"));
const showToast = vi.fn((message: string) => events.push(`toast: ${message}`));
const callApi = vi.fn<(url: string, init: RequestInit) => Promise<ApiCall<MyQuestionResponse>>>();

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/components/ui/toast", () => ({ useToast: () => showToast }));
vi.mock("@/app/call-api", async (importActual) => ({
  ...(await importActual<typeof import("@/app/call-api")>()),
  callApi: (url: string, init: RequestInit) => callApi(url, init),
}));

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.removeAttribute("open");
  };
});

beforeEach(() => {
  events.length = 0;
  refresh.mockClear();
  showToast.mockClear();
  callApi.mockReset();
});

afterEach(cleanup);

const unclearQuestion: MyQuestion = {
  id: "0d6c1c1e-5b8f-4a55-9f0b-6a1f2b3c4d5e",
  lectureId: "4a2b1c3d-0000-4000-8000-000000000001",
  followUpOf: null,
  text: "Why do leaves need sunlight? I'm Riya",
  contextLine: null,
  citedLine: null,
  answer: "This lecture doesn’t cover that.",
  abstainReason: "no_match",
  status: "unclear",
  sharedWithClass: false,
  teacherReply: null,
  createdAt: "2026-11-10T10:00:00.000Z",
};

function renderSheet() {
  const spies = {
    onClose: vi.fn(() => events.push("close share sheet")),
    onShared: vi.fn((question: MyQuestion) => events.push(`shared: ${question.text}`)),
    closeDoubtSheet: vi.fn(() => events.push("close doubt sheet")),
  };
  render(<ShareDoubtSheet question={unclearQuestion} teacherName="Ms. Verma" {...spies} />);
  return spies;
}

describe("ShareDoubtSheet", () => {
  it("starts from the question's words and says who will see them", () => {
    renderSheet();

    const field = screen.getByRole("textbox", { name: "Your doubt, as your class will read it" });
    expect((field as HTMLInputElement).value).toBe("Why do leaves need sunlight? I'm Riya");
    expect(
      screen.getByText("Your classmates and teacher see these words, never your name. Don’t put your name in it."),
    ).toBeTruthy();
  });

  it("previews exactly what classmates will see: the edited words and the lecture's line, never Echo's explanation", async () => {
    const user = userEvent.setup();
    const answeredFromLine: MyQuestion = {
      ...unclearQuestion,
      citedLine: { id: "8b0f3a52-8f0e-4f2a-9a43-1f2c3d4e5f60", startMs: 760_000, text: "Chlorophyll traps sunlight." },
      answer: "Sunlight joins water and carbon dioxide into food.",
      abstainReason: null,
    };
    render(<ShareDoubtSheet question={answeredFromLine} teacherName="Ms. Verma" onClose={vi.fn()} onShared={vi.fn()} closeDoubtSheet={vi.fn()} />);

    const field = screen.getByRole("textbox", { name: "Your doubt, as your class will read it" });
    await user.clear(field);
    await user.type(field, "Why do leaves need sunlight?");
    const preview = screen.getByRole("region", { name: "What your class will see" });

    expect(preview.textContent).toContain("Why do leaves need sunlight?");
    expect(preview.textContent).not.toContain("I'm Riya");
    expect(preview.textContent).toContain("Chlorophyll traps sunlight.");
    expect(preview.textContent).toContain("12:40");
    expect(preview.textContent).toContain("Echo’s explanation stays private. Only you see it.");
    expect(screen.queryByText("Sunlight joins water and carbon dioxide into food.")).toBeNull();
  });

  it("shares the edited words, closes both sheets before toasting, then refreshes", async () => {
    const user = userEvent.setup();
    callApi.mockResolvedValue({
      ok: true,
      data: { question: { ...unclearQuestion, text: "Why do leaves need sunlight?", sharedWithClass: true } },
    });
    renderSheet();

    const field = screen.getByRole("textbox", { name: "Your doubt, as your class will read it" });
    await user.clear(field);
    await user.type(field, "Why do leaves need sunlight?");
    await user.click(screen.getByRole("button", { name: "Add to class doubts" }));

    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(callApi).toHaveBeenCalledWith(`/api/questions/${unclearQuestion.id}/share`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "Why do leaves need sunlight?" }),
    });
    expect(events).toEqual([
      "shared: Why do leaves need sunlight?",
      "close share sheet",
      "close doubt sheet",
      "toast: Added to class doubts, anonymously. Ms. Verma will see it.",
      "refresh",
    ]);
  });

  it("keeps the sheet open and reports a failed share", async () => {
    const user = userEvent.setup();
    callApi.mockResolvedValue({ ok: false, failure: { status: null, code: null, message: "offline" } });
    const { onClose, closeDoubtSheet } = renderSheet();

    await user.click(screen.getByRole("button", { name: "Add to class doubts" }));

    expect((await screen.findByRole("alert")).textContent).toBe("Couldn’t share that. Check your connection and try again.");
    expect(onClose).not.toHaveBeenCalled();
    expect(closeDoubtSheet).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("closes quietly and refreshes when the question was already shared", async () => {
    const user = userEvent.setup();
    callApi.mockResolvedValue({ ok: false, failure: { status: 409, code: "conflict", message: "Already shared." } });
    const { onClose, onShared } = renderSheet();

    await user.click(screen.getByRole("button", { name: "Add to class doubts" }));

    await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
    expect(onClose).toHaveBeenCalledOnce();
    expect(onShared).not.toHaveBeenCalled();
    expect(showToast).not.toHaveBeenCalled();
  });

  it("sends nothing when the words are cleared", async () => {
    const user = userEvent.setup();
    renderSheet();

    const field = screen.getByRole("textbox", { name: "Your doubt, as your class will read it" });
    await user.clear(field);
    await user.type(field, "   ");
    await user.click(screen.getByRole("button", { name: "Add to class doubts" }));

    expect(callApi).not.toHaveBeenCalled();
  });
});
