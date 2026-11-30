// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ApiCall } from "@/app/call-api";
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
    followUpOf: null,
    text: "Why green?",
    contextLine: chlorophyllLine,
    citedLine: chlorophyllLine,
    answer: "Chlorophyll reflects green light.",
    abstainReason: null,
    status: "answered",
    sharedWithClass: false,
    teacherReply: null,
    createdAt: "2026-11-28T10:00:00.000Z",
    ...overrides,
  };
}

function replyWith(call: ApiCall<MyQuestionResponse>) {
  callApi.mockResolvedValue(call);
}

/** A reply the test sends when it chooses, to look at the screen while the answer is on its way. */
function replyLater(): (call: ApiCall<MyQuestionResponse>) => void {
  let send: (call: ApiCall<MyQuestionResponse>) => void = () => {};
  callApi.mockReturnValueOnce(new Promise((resolve) => (send = resolve)));
  return (call) => send(call);
}

function sentBody(callIndex: number) {
  const [, init] = callApi.mock.calls[callIndex] as [string, RequestInit];
  return JSON.parse(init.body as string);
}

beforeEach(() => vi.useFakeTimers());

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  callApi.mockReset();
  refresh.mockReset();
});

describe("useAskFlow", () => {
  it("posts the question with a request id, its context line and voice transcript", async () => {
    replyWith({ ok: true, data: { question: answeredQuestion() } });
    const { result } = renderHook(() => useAskFlow({ lectureId: LECTURE_ID, onShow: vi.fn() }));

    await act(() => result.current.ask("  Why green?  ", chlorophyllLine, { heardText: "why green" }));

    expect(callApi).toHaveBeenCalledOnce();
    const [url, init] = callApi.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`/api/lectures/${LECTURE_ID}/questions`);
    expect(init.method).toBe("POST");
    expect(sentBody(0)).toEqual({
      requestId: expect.stringMatching(/^[0-9a-f-]{36}$/),
      heardText: "why green",
      text: "Why green?",
      contextLineId: chlorophyllLine.id,
      followUpOf: null,
    });
  });

  it("sends an empty transcript and no context line for a typed question", async () => {
    replyWith({ ok: true, data: { question: answeredQuestion({ contextLine: null }) } });
    const { result } = renderHook(() => useAskFlow({ lectureId: LECTURE_ID, onShow: vi.fn() }));

    await act(() => result.current.ask("What is a stoma?", null));

    expect(sentBody(0)).toEqual({
      requestId: expect.any(String),
      heardText: "",
      text: "What is a stoma?",
      contextLineId: null,
      followUpOf: null,
    });
  });

  it("sends a simpler explanation as a follow-up of the student's question, keeping its context line", async () => {
    replyWith({ ok: true, data: { question: answeredQuestion() } });
    const { result } = renderHook(() => useAskFlow({ lectureId: LECTURE_ID, onShow: vi.fn() }));

    await act(() =>
      result.current.ask("Explain this more simply: Why green?", chlorophyllLine, {
        followUpOf: "0d6c1c1e-5b8f-4a55-9f0b-6a1f2b3c4d5e",
      }),
    );

    expect(sentBody(0)).toEqual({
      requestId: expect.any(String),
      heardText: "",
      text: "Explain this more simply: Why green?",
      contextLineId: chlorophyllLine.id,
      followUpOf: "0d6c1c1e-5b8f-4a55-9f0b-6a1f2b3c4d5e",
    });
  });

  it("ignores a blank question", async () => {
    const { result } = renderHook(() => useAskFlow({ lectureId: LECTURE_ID, onShow: vi.fn() }));

    await act(() => result.current.ask("   ", chlorophyllLine));

    expect(callApi).not.toHaveBeenCalled();
    expect(result.current.active).toBeNull();
  });

  it("shows a quick answer the moment it arrives, without the loader", async () => {
    const question = answeredQuestion();
    const send = replyLater();
    const onShow = vi.fn();
    const { result } = renderHook(() => useAskFlow({ lectureId: LECTURE_ID, onShow }));

    let asking: Promise<void> = Promise.resolve();
    act(() => {
      asking = result.current.ask("Why green?", chlorophyllLine);
    });
    await act(() => vi.advanceTimersByTimeAsync(120));
    await act(async () => {
      send({ ok: true, data: { question } });
      await asking;
    });

    expect(result.current.active).toEqual({ status: "answered", question });
    expect(onShow).toHaveBeenCalledOnce();
    await act(() => vi.advanceTimersByTimeAsync(1_000));
    expect(result.current.active).toEqual({ status: "answered", question });
  });

  it("shows the loader only once the answer has taken 300 ms", async () => {
    replyLater();
    const onShow = vi.fn();
    const { result } = renderHook(() => useAskFlow({ lectureId: LECTURE_ID, onShow }));

    act(() => void result.current.ask("Why green?", chlorophyllLine));
    await act(() => vi.advanceTimersByTimeAsync(299));
    expect(result.current.active).toBeNull();
    expect(onShow).not.toHaveBeenCalled();

    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(result.current.active).toEqual({ status: "loading", text: "Why green?", contextLine: chlorophyllLine });
    expect(onShow).toHaveBeenCalledOnce();
  });

  it("reports the answer as pending from the ask until the reply", async () => {
    const send = replyLater();
    const { result } = renderHook(() => useAskFlow({ lectureId: LECTURE_ID, onShow: vi.fn() }));
    expect(result.current.answerPending).toBe(false);

    let asking: Promise<void> = Promise.resolve();
    act(() => {
      asking = result.current.ask("Why green?", chlorophyllLine);
    });
    expect(result.current.answerPending).toBe(true);

    await act(async () => {
      send({ ok: true, data: { question: answeredQuestion() } });
      await asking;
    });
    expect(result.current.answerPending).toBe(false);
  });

  it("ignores a second question while the first is being answered", async () => {
    const send = replyLater();
    const { result } = renderHook(() => useAskFlow({ lectureId: LECTURE_ID, onShow: vi.fn() }));

    let asking: Promise<void> = Promise.resolve();
    act(() => {
      asking = result.current.ask("Why green?", chlorophyllLine);
    });
    await act(() => result.current.ask("Why green?", chlorophyllLine));
    await act(async () => {
      send({ ok: true, data: { question: answeredQuestion() } });
      await asking;
    });

    expect(callApi).toHaveBeenCalledOnce();
  });

  it("refreshes the server data once the answer arrives", async () => {
    replyWith({ ok: true, data: { question: answeredQuestion() } });
    const { result } = renderHook(() => useAskFlow({ lectureId: LECTURE_ID, onShow: vi.fn() }));

    await act(() => result.current.ask("Why green?", chlorophyllLine));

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
    const onShow = vi.fn();
    const { result } = renderHook(() => useAskFlow({ lectureId: LECTURE_ID, onShow }));

    await act(() => result.current.ask("Why green?", chlorophyllLine));

    expect(result.current.active).toEqual({
      status: "failed",
      text: "Why green?",
      contextLine: chlorophyllLine,
      heardText: "",
      message: shown,
    });
    expect(onShow).toHaveBeenCalledOnce();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("retries a failed question with the same request id, text, context line and voice transcript", async () => {
    callApi
      .mockResolvedValueOnce({ ok: false, failure: { status: null, code: null, message: "Couldn't reach Echo." } })
      .mockResolvedValueOnce({ ok: true, data: { question: answeredQuestion() } });
    const { result } = renderHook(() => useAskFlow({ lectureId: LECTURE_ID, onShow: vi.fn() }));
    await act(() => result.current.ask("Why green?", chlorophyllLine, { heardText: "why green" }));

    await act(async () => {
      result.current.retry();
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(callApi).toHaveBeenCalledTimes(2);
    expect(sentBody(1)).toEqual(sentBody(0));
    expect(sentBody(1)).toEqual({
      requestId: expect.any(String),
      heardText: "why green",
      text: "Why green?",
      contextLineId: chlorophyllLine.id,
      followUpOf: null,
    });
    expect(result.current.active).toEqual({ status: "answered", question: answeredQuestion() });
  });

  it("gives each new question its own request id", async () => {
    replyWith({ ok: true, data: { question: answeredQuestion() } });
    const { result } = renderHook(() => useAskFlow({ lectureId: LECTURE_ID, onShow: vi.fn() }));

    await act(() => result.current.ask("Explain this simply", chlorophyllLine));
    await act(() => result.current.ask("Explain this simply", chlorophyllLine));

    expect(sentBody(1).requestId).not.toBe(sentBody(0).requestId);
  });

  it("has nothing to retry after an answered question", async () => {
    replyWith({ ok: true, data: { question: answeredQuestion() } });
    const { result } = renderHook(() => useAskFlow({ lectureId: LECTURE_ID, onShow: vi.fn() }));
    await act(() => result.current.ask("Why green?", chlorophyllLine));

    act(() => result.current.retry());

    expect(callApi).toHaveBeenCalledOnce();
  });
});
