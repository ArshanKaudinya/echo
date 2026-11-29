// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ApiCall } from "@/app/call-api";
import { MIN_ANSWER_LOADER_MS } from "@/contracts/enums";
import type { LineRef } from "@/contracts/lines";
import type { MyQuestion, MyQuestionResponse } from "@/contracts/student";
import { useAskFlow } from "./use-ask-flow";

const callApi = vi.hoisted(() => vi.fn());
const refresh = vi.hoisted(() => vi.fn());

vi.mock("@/app/call-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/app/call-api")>()),
  callApi,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const LECTURE_ID = "5b0e7c1e-1111-4a5b-9c3d-000000000001";

const chlorophyllLine: LineRef = {
  id: "5b0e7c1e-2222-4a5b-9c3d-000000000002",
  startMs: 760_000,
  text: "Chlorophyll traps sunlight.",
};

function answeredQuestion(overrides: Partial<MyQuestion> = {}): MyQuestion {
  return {
    id: "5b0e7c1e-3333-4a5b-9c3d-000000000003",
    lectureId: LECTURE_ID,
    text: "Why green?",
    contextLine: chlorophyllLine,
    citedLine: chlorophyllLine,
    answer: "Chlorophyll reflects green light.",
    status: "answered",
    sharedWithClass: false,
    createdAt: "2026-11-28T10:00:00.000Z",
    ...overrides,
  };
}

function replyWith(call: ApiCall<MyQuestionResponse>) {
  callApi.mockResolvedValue(call);
}

beforeEach(() => vi.useFakeTimers());

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  callApi.mockReset();
  refresh.mockReset();
});

describe("useAskFlow", () => {
  it("posts the question with its context line and voice transcript", async () => {
    replyWith({ ok: true, data: { question: answeredQuestion() } });
    const { result } = renderHook(() => useAskFlow({ lectureId: LECTURE_ID }));

    await act(async () => {
      const asking = result.current.ask("  Why green?  ", chlorophyllLine, "why green");
      await vi.advanceTimersByTimeAsync(MIN_ANSWER_LOADER_MS);
      await asking;
    });

    expect(callApi).toHaveBeenCalledOnce();
    const [url, init] = callApi.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`/api/lectures/${LECTURE_ID}/questions`);
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual({
      requestId: expect.any(String),
      heardText: "why green",
      text: "Why green?",
      contextLineId: chlorophyllLine.id,
    });
  });

  it("sends an empty transcript and no context line for a typed question", async () => {
    replyWith({ ok: true, data: { question: answeredQuestion({ contextLine: null }) } });
    const { result } = renderHook(() => useAskFlow({ lectureId: LECTURE_ID }));

    await act(async () => {
      const asking = result.current.ask("What is a stoma?", null);
      await vi.advanceTimersByTimeAsync(MIN_ANSWER_LOADER_MS);
      await asking;
    });

    const [, init] = callApi.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toEqual({ requestId: expect.any(String), heardText: "", text: "What is a stoma?", contextLineId: null });
  });

  it("ignores a blank question", async () => {
    const { result } = renderHook(() => useAskFlow({ lectureId: LECTURE_ID }));

    await act(() => result.current.ask("   ", chlorophyllLine));

    expect(callApi).not.toHaveBeenCalled();
    expect(result.current.active).toBeNull();
  });

  it("keeps the loader up for the minimum time even when the answer is instant", async () => {
    const question = answeredQuestion();
    replyWith({ ok: true, data: { question } });
    const { result } = renderHook(() => useAskFlow({ lectureId: LECTURE_ID }));

    let asking: Promise<void> = Promise.resolve();
    act(() => {
      asking = result.current.ask("Why green?", chlorophyllLine);
    });
    expect(result.current.active).toEqual({ status: "loading", text: "Why green?", contextLine: chlorophyllLine });

    await act(() => vi.advanceTimersByTimeAsync(MIN_ANSWER_LOADER_MS - 1));
    expect(result.current.active?.status).toBe("loading");

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
      await asking;
    });
    expect(result.current.active).toEqual({ status: "answered", question });
  });

  it("refreshes the server data once the answer arrives", async () => {
    replyWith({ ok: true, data: { question: answeredQuestion() } });
    const { result } = renderHook(() => useAskFlow({ lectureId: LECTURE_ID }));

    await act(async () => {
      const asking = result.current.ask("Why green?", chlorophyllLine);
      await vi.advanceTimersByTimeAsync(MIN_ANSWER_LOADER_MS);
      await asking;
    });

    expect(refresh).toHaveBeenCalledOnce();
  });

  it.each([
    {
      failure: { status: null, code: null, message: "Couldn't reach Echo." },
      shown: "You're offline. Ask again when you're back online.",
    },
    {
      failure: { status: 503, code: "key_not_set" as const, message: "Language model key not set (GEMINI_API_KEY)." },
      shown: "AI key not set, so Echo can't answer doubts yet.",
    },
    {
      failure: { status: 429, code: "rate_limited" as const, message: "Slow down." },
      shown: "Too many questions at once. Wait a minute and ask again.",
    },
    {
      failure: { status: 502, code: "provider_error" as const, message: "Gemini failed." },
      shown: "Echo couldn't answer just now. Please ask again.",
    },
  ])("fails with a message the student can act on: $shown", async ({ failure, shown }) => {
    replyWith({ ok: false, failure });
    const { result } = renderHook(() => useAskFlow({ lectureId: LECTURE_ID }));

    await act(async () => {
      const asking = result.current.ask("Why green?", chlorophyllLine);
      await vi.advanceTimersByTimeAsync(MIN_ANSWER_LOADER_MS);
      await asking;
    });

    expect(result.current.active).toEqual({
      status: "failed",
      text: "Why green?",
      contextLine: chlorophyllLine,
      heardText: "",
      message: shown,
    });
    expect(refresh).not.toHaveBeenCalled();
  });

  it("asks a failed question again with the same text, context line and voice transcript", async () => {
    callApi
      .mockResolvedValueOnce({ ok: false, failure: { status: null, code: null, message: "Couldn't reach Echo." } })
      .mockResolvedValueOnce({ ok: true, data: { question: answeredQuestion() } });
    const { result } = renderHook(() => useAskFlow({ lectureId: LECTURE_ID }));
    await act(async () => {
      const asking = result.current.ask("Why green?", chlorophyllLine, "why green");
      await vi.advanceTimersByTimeAsync(MIN_ANSWER_LOADER_MS);
      await asking;
    });

    await act(async () => {
      result.current.retry();
      await vi.advanceTimersByTimeAsync(MIN_ANSWER_LOADER_MS);
    });

    expect(callApi).toHaveBeenCalledTimes(2);
    const [, retryInit] = callApi.mock.calls[1] as [string, RequestInit];
    expect(JSON.parse(retryInit.body as string)).toEqual({
      requestId: expect.any(String),
      heardText: "why green",
      text: "Why green?",
      contextLineId: chlorophyllLine.id,
    });
    expect(result.current.active).toEqual({ status: "answered", question: answeredQuestion() });
  });

  it("drops an answer that arrives after the student dismissed the card", async () => {
    replyWith({ ok: true, data: { question: answeredQuestion() } });
    const { result } = renderHook(() => useAskFlow({ lectureId: LECTURE_ID }));

    let asking: Promise<void> = Promise.resolve();
    act(() => {
      asking = result.current.ask("Why green?", chlorophyllLine);
    });
    act(() => result.current.dismiss());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(MIN_ANSWER_LOADER_MS);
      await asking;
    });

    expect(result.current.active).toBeNull();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("shows only the newest question when the student asks again before the first is answered", async () => {
    const second = answeredQuestion({ id: "5b0e7c1e-4444-4a5b-9c3d-000000000004", text: "Give me an example" });
    callApi
      .mockResolvedValueOnce({ ok: true, data: { question: answeredQuestion() } })
      .mockResolvedValueOnce({ ok: true, data: { question: second } });
    const { result } = renderHook(() => useAskFlow({ lectureId: LECTURE_ID }));

    await act(async () => {
      const first = result.current.ask("Why green?", chlorophyllLine);
      const again = result.current.ask("Give me an example", chlorophyllLine);
      await vi.advanceTimersByTimeAsync(MIN_ANSWER_LOADER_MS);
      await Promise.all([first, again]);
    });

    expect(result.current.active).toEqual({ status: "answered", question: second });
  });
});
