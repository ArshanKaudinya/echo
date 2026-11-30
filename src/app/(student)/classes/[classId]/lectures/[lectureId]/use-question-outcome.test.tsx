// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ApiCall } from "@/app/call-api";
import type { MyQuestion, MyQuestionResponse } from "@/contracts/student";
import { useQuestionOutcome } from "./use-question-outcome";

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

beforeEach(() => {
  events.length = 0;
  refresh.mockClear();
  showToast.mockClear();
  callApi.mockReset();
});

afterEach(cleanup);

const questionId = "0d6c1c1e-5b8f-4a55-9f0b-6a1f2b3c4d5e";

function savedQuestion(status: MyQuestion["status"]): MyQuestion {
  return {
    id: questionId,
    lectureId: "4a2b1c3d-0000-4000-8000-000000000001",
    followUpOf: null,
    text: "Why do leaves need sunlight?",
    contextLine: null,
    citedLine: null,
    answer: "Sunlight joins water and carbon dioxide into food.",
    abstainReason: "no_match",
    status,
    sharedWithClass: false,
    teacherReply: null,
    createdAt: "2026-11-10T10:00:00.000Z",
  };
}

function RateButtons({ onOutcome, closeSheet }: { onOutcome: (question: MyQuestion) => void; closeSheet: () => void }) {
  const { pendingOutcome, failed, submit } = useQuestionOutcome({ onOutcome, closeSheet });
  return (
    <>
      <button type="button" aria-busy={pendingOutcome === "understood"} onClick={() => submit(questionId, "understood")}>
        Got it
      </button>
      <button type="button" onClick={() => submit(questionId, "still_unclear")}>
        Still unclear
      </button>
      {failed && <p role="alert">failed</p>}
    </>
  );
}

describe("useQuestionOutcome", () => {
  it("closes the sheet before toasting \"Got it\", then refreshes", async () => {
    const user = userEvent.setup();
    callApi.mockResolvedValue({ ok: true, data: { question: savedQuestion("resolved") } });
    const onOutcome = vi.fn((question: MyQuestion) => events.push(`outcome: ${question.status}`));
    const closeSheet = vi.fn(() => events.push("close"));
    render(<RateButtons onOutcome={onOutcome} closeSheet={closeSheet} />);

    await user.click(screen.getByRole("button", { name: "Got it" }));

    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(events).toEqual(["outcome: resolved", "close", "toast: Nice. Marked as understood.", "refresh"]);
    expect(callApi).toHaveBeenCalledWith(`/api/questions/${questionId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ outcome: "understood" }),
    });
  });

  it("records \"Still unclear\" privately: no toast, and the sheet stays open for what to do next", async () => {
    const user = userEvent.setup();
    callApi.mockResolvedValue({ ok: true, data: { question: savedQuestion("unclear") } });
    const onOutcome = vi.fn((question: MyQuestion) => events.push(`outcome: ${question.status}`));
    const closeSheet = vi.fn(() => events.push("close"));
    render(<RateButtons onOutcome={onOutcome} closeSheet={closeSheet} />);

    await user.click(screen.getByRole("button", { name: "Still unclear" }));

    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(events).toEqual(["outcome: unclear", "refresh"]);
    expect(callApi).toHaveBeenCalledWith(`/api/questions/${questionId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ outcome: "still_unclear" }),
    });
  });

  it("marks the pressed outcome pending while the request runs", async () => {
    const user = userEvent.setup();
    let reply: (call: ApiCall<MyQuestionResponse>) => void = () => {};
    callApi.mockReturnValue(new Promise((settle) => (reply = settle)));
    render(<RateButtons onOutcome={vi.fn()} closeSheet={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: "Got it" }));

    expect(screen.getByRole("button", { name: "Got it" }).getAttribute("aria-busy")).toBe("true");
    reply({ ok: true, data: { question: savedQuestion("resolved") } });
    await waitFor(() => expect(showToast).toHaveBeenCalledWith("Nice. Marked as understood."));
    expect(screen.getByRole("button", { name: "Got it" }).getAttribute("aria-busy")).toBe("false");
  });

  it("refreshes quietly when the question was already rated", async () => {
    const user = userEvent.setup();
    callApi.mockResolvedValue({ ok: false, failure: { status: 409, code: "conflict", message: "Already rated." } });
    const closeSheet = vi.fn();
    render(<RateButtons onOutcome={vi.fn()} closeSheet={closeSheet} />);

    await user.click(screen.getByRole("button", { name: "Got it" }));

    await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
    expect(showToast).not.toHaveBeenCalled();
    expect(closeSheet).not.toHaveBeenCalled();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("keeps the sheet open and reports any other failure", async () => {
    const user = userEvent.setup();
    callApi.mockResolvedValue({ ok: false, failure: { status: null, code: null, message: "offline" } });
    const closeSheet = vi.fn();
    render(<RateButtons onOutcome={vi.fn()} closeSheet={closeSheet} />);

    await user.click(screen.getByRole("button", { name: "Got it" }));

    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(closeSheet).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });
});
