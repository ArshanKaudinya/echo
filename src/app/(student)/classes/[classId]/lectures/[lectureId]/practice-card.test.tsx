// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ApiCall } from "@/app/call-api";
import type { PracticeAttemptResponse, StudentPractice } from "@/contracts/student";
import { PracticeCard } from "./practice-card";

const refresh = vi.fn();
const showToast = vi.fn();
const callApi = vi.fn<(url: string, init: RequestInit) => Promise<ApiCall<PracticeAttemptResponse>>>();

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/components/ui/toast", () => ({ useToast: () => showToast }));
vi.mock("@/app/call-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/app/call-api")>()),
  callApi: (url: string, init: RequestInit) => callApi(url, init),
}));
vi.mock("./use-voice-question", () => ({
  useVoiceQuestion: () => ({ listening: false, transcribing: false, toggle: vi.fn() }),
}));

const LECTURE_ID = "5f0c9e1a-2b3d-4c5e-8f60-718293a4b5c6";
const CLASS_ID = "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
const QUESTION = "Does adding pressure shift N2O4 ⇌ 2NO2?";
const TEACHER_ANSWER = "Left: fewer moles of gas.";

beforeEach(() => {
  refresh.mockReset();
  showToast.mockReset();
  callApi.mockReset();
});

afterEach(cleanup);

function replyWith(practice: StudentPractice) {
  callApi.mockResolvedValueOnce({ ok: true, data: { practice } });
}

function sentBody(call: number): unknown {
  const init = callApi.mock.calls[call]![1];
  return JSON.parse(String(init.body));
}

describe("PracticeCard", () => {
  it("asks for a try first and never shows the teacher's answer before it", () => {
    render(
      <PracticeCard
        lectureId={LECTURE_ID}
        classId={CLASS_ID}
        practice={{ revision: 1, question: QUESTION, myAttempt: null, answer: null }}
        onAsk={vi.fn()}
      />,
    );

    expect(screen.getByRole("region", { name: "Try a new example" })).toBeTruthy();
    expect(screen.getByText(QUESTION)).toBeTruthy();
    expect(screen.getByRole("textbox", { name: "Your answer" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Say your answer" })).toBeTruthy();
    expect((screen.getByRole("button", { name: "Check my answer" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByText("Teacher's answer")).toBeNull();
  });

  it("goes from a try to the teacher's answer, a rating, asking about it, and a fresh try", async () => {
    const user = userEvent.setup();
    const onAsk = vi.fn();
    render(
      <PracticeCard
        lectureId={LECTURE_ID}
        classId={CLASS_ID}
        practice={{ revision: 1, question: QUESTION, myAttempt: null, answer: null }}
        onAsk={onAsk}
      />,
    );

    replyWith({ revision: 1, question: QUESTION, myAttempt: { response: "It shifts right", selfAssessment: null }, answer: TEACHER_ANSWER });
    await user.type(screen.getByRole("textbox", { name: "Your answer" }), "It shifts right");
    await user.click(screen.getByRole("button", { name: "Check my answer" }));

    expect(callApi.mock.calls[0]![0]).toBe(`/api/lectures/${LECTURE_ID}/practice/attempt`);
    expect(callApi.mock.calls[0]![1].method).toBe("POST");
    expect(sentBody(0)).toEqual({ revision: 1, response: "It shifts right" });
    expect(await screen.findByText(TEACHER_ANSWER)).toBeTruthy();
    expect(screen.getByText("It shifts right")).toBeTruthy();
    expect(screen.getByRole("group", { name: "How did yours compare?" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Ask about this" })).toBeNull();
    expect(refresh).toHaveBeenCalledOnce();

    replyWith({ revision: 1, question: QUESTION, myAttempt: { response: "It shifts right", selfAssessment: "not_yet" }, answer: TEACHER_ANSWER });
    await user.click(screen.getByRole("button", { name: "Not yet" }));

    expect(sentBody(1)).toEqual({ revision: 1, selfAssessment: "not_yet" });
    expect((await screen.findByRole("button", { name: "Not yet" })).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "Got it" }).getAttribute("aria-pressed")).toBe("false");

    await user.click(await screen.findByRole("button", { name: "Ask about this" }));

    expect(onAsk).toHaveBeenCalledWith(QUESTION);

    await user.click(screen.getByRole("button", { name: "Try again" }));
    const field = screen.getByRole("textbox", { name: "Your answer" });
    expect(document.activeElement).toBe(field);
    replyWith({ revision: 1, question: QUESTION, myAttempt: { response: "It shifts left", selfAssessment: null }, answer: TEACHER_ANSWER });
    await user.type(field, "It shifts left");
    await user.click(screen.getByRole("button", { name: "Check my answer" }));

    expect(sentBody(2)).toEqual({ revision: 1, response: "It shifts left" });
    expect(await screen.findByText("It shifts left")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Not yet" }).getAttribute("aria-pressed")).toBe("false");
    expect(screen.queryByRole("button", { name: "Ask about this" })).toBeNull();
  });

  it("goes back to the earlier try when trying again is cancelled", async () => {
    const user = userEvent.setup();
    render(
      <PracticeCard
        lectureId={LECTURE_ID}
        classId={CLASS_ID}
        practice={{ revision: 1, question: QUESTION, myAttempt: { response: "It shifts left", selfAssessment: "got_it" }, answer: TEACHER_ANSWER }}
        onAsk={vi.fn()}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Try again" }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(screen.getByText(TEACHER_ANSWER)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Got it" }).getAttribute("aria-pressed")).toBe("true");
    expect(callApi).not.toHaveBeenCalled();
  });

  it("keeps the student's answer and toasts when saving fails", async () => {
    const user = userEvent.setup();
    callApi.mockResolvedValueOnce({ ok: false, failure: { status: null, code: null, message: "unreachable" } });
    render(
      <PracticeCard
        lectureId={LECTURE_ID}
        classId={CLASS_ID}
        practice={{ revision: 1, question: QUESTION, myAttempt: null, answer: null }}
        onAsk={vi.fn()}
      />,
    );

    await user.type(screen.getByRole("textbox", { name: "Your answer" }), "It shifts left");
    await user.click(screen.getByRole("button", { name: "Check my answer" }));

    expect(showToast).toHaveBeenCalledWith("You're offline. Try again when you're connected.");
    expect((screen.getByRole("textbox", { name: "Your answer" }) as HTMLInputElement).value).toBe("It shifts left");
    expect(refresh).not.toHaveBeenCalled();
  });
});
