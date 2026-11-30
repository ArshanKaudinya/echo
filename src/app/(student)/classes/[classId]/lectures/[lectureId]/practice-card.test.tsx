// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { HoldToTalkCallbacks } from "@/app/_shared/use-hold-to-talk";
import type { ApiCall } from "@/app/call-api";
import type { StudentPractice } from "@/contracts/student";
import { PracticeCard } from "./practice-card";
import { usePracticeState } from "./use-practice-state";

const refresh = vi.fn();
const showToast = vi.fn();
const callApi = vi.fn<(url: string, init: RequestInit) => Promise<ApiCall<unknown>>>();
/** The last callbacks the fake microphone was given, so a test can finish a recording. */
const mic = vi.hoisted(() => ({ callbacks: null as HoldToTalkCallbacks | null, releases: 0 }));

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/components/ui/toast", () => ({ useToast: () => showToast }));
vi.mock("@/app/call-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/app/call-api")>()),
  callApi: (url: string, init: RequestInit) => callApi(url, init),
}));
vi.mock("@/app/_shared/use-hold-to-talk", async () => {
  const { useState: useMicState } = await import("react");
  return {
    useHoldToTalk: (callbacks: HoldToTalkCallbacks) => {
      const [phase, setPhase] = useMicState<"idle" | "recording">("idle");
      mic.callbacks = callbacks;
      return {
        phase,
        press: async () => setPhase("recording"),
        release: () => {
          mic.releases += 1;
          setPhase("idle");
        },
      };
    },
  };
});

const LECTURE_ID = "5f0c9e1a-2b3d-4c5e-8f60-718293a4b5c6";
const CLASS_ID = "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
const QUESTION = "Does adding pressure shift N2O4 ⇌ 2NO2?";
const TEACHER_ANSWER = "Left: fewer moles of gas.";
const ATTEMPT_URL = `/api/lectures/${LECTURE_ID}/practice/attempt`;

const untried: StudentPractice = { revision: 1, question: QUESTION, myAttempt: null, answer: null };

beforeEach(() => {
  refresh.mockReset();
  showToast.mockReset();
  callApi.mockReset();
  mic.callbacks = null;
  mic.releases = 0;
});

afterEach(cleanup);

function replyWith(practice: StudentPractice) {
  callApi.mockResolvedValueOnce({ ok: true, data: { practice } });
}

function transcribeTo(correctedText: string) {
  callApi.mockResolvedValueOnce({ ok: true, data: { heardText: correctedText, correctedText } });
}

function attemptBodies(): unknown[] {
  return callApi.mock.calls.filter(([url]) => url === ATTEMPT_URL).map(([, init]) => JSON.parse(String(init.body)));
}

/** Finishes the fake recording; the voice hook then sends it to be transcribed. */
async function finishRecording() {
  await act(async () => mic.callbacks?.onRecorded(new Blob(["speech"])));
}

/** The lecture screen's arrangement: the state lives above the card, which can move between two places. */
function Practice({ practice, onAsk = vi.fn(), onListeningStart = vi.fn() }: {
  practice: StudentPractice;
  onAsk?: (text: string) => void;
  onListeningStart?: () => void;
}) {
  const state = usePracticeState({ lectureId: LECTURE_ID, classId: CLASS_ID, practice, onListeningStart });
  const [inPanel, setInPanel] = useState(false);
  if (!state) return null;
  const card = <PracticeCard id="practice" state={state} onAsk={onAsk} />;
  return (
    <>
      <button type="button" onClick={() => setInPanel((panel) => !panel)}>
        Resize
      </button>
      {inPanel ? <aside>{card}</aside> : <section>{card}</section>}
    </>
  );
}

function answerField(): HTMLTextAreaElement {
  return screen.getByRole("textbox", { name: "Your answer" }) as HTMLTextAreaElement;
}

function compareButton(): HTMLButtonElement {
  return screen.getByRole("button", { name: "Compare with your teacher's answer" }) as HTMLButtonElement;
}

describe("PracticeCard", () => {
  it("asks for a try first and never shows the teacher's answer before it", () => {
    render(<Practice practice={untried} />);

    expect(screen.getByRole("region", { name: "Try a new example" })).toBeTruthy();
    expect(screen.getByText(QUESTION)).toBeTruthy();
    expect(answerField().tagName).toBe("TEXTAREA");
    expect(screen.getByRole("button", { name: "Say your answer" })).toBeTruthy();
    expect(compareButton().disabled).toBe(true);
    expect(screen.queryByText("Teacher's answer")).toBeNull();
  });

  it("goes from a try to the teacher's answer, a rating, asking about it, and a fresh try", async () => {
    const user = userEvent.setup();
    const onAsk = vi.fn();
    render(<Practice practice={untried} onAsk={onAsk} />);

    replyWith({ revision: 1, question: QUESTION, myAttempt: { response: "It shifts right", selfAssessment: null }, answer: TEACHER_ANSWER });
    await user.type(answerField(), "It shifts right");
    await user.click(compareButton());

    expect(callApi.mock.calls[0]![0]).toBe(ATTEMPT_URL);
    expect(attemptBodies()[0]).toEqual({ revision: 1, response: "It shifts right" });
    expect(await screen.findByText(TEACHER_ANSWER)).toBeTruthy();
    expect(screen.getByText("It shifts right")).toBeTruthy();
    expect(screen.getByRole("group", { name: "How did yours compare?" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Ask about this" })).toBeNull();
    expect(refresh).toHaveBeenCalledOnce();

    replyWith({ revision: 1, question: QUESTION, myAttempt: { response: "It shifts right", selfAssessment: "not_yet" }, answer: TEACHER_ANSWER });
    await user.click(screen.getByRole("button", { name: "Not yet" }));

    expect(attemptBodies()[1]).toEqual({ revision: 1, selfAssessment: "not_yet" });
    expect((await screen.findByRole("button", { name: "Not yet" })).getAttribute("aria-pressed")).toBe("true");

    await user.click(await screen.findByRole("button", { name: "Ask about this" }));
    expect(onAsk).toHaveBeenCalledWith(QUESTION);

    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(document.activeElement).toBe(answerField());
    replyWith({ revision: 1, question: QUESTION, myAttempt: { response: "It shifts left", selfAssessment: null }, answer: TEACHER_ANSWER });
    await user.type(answerField(), "It shifts left");
    await user.click(compareButton());

    expect(attemptBodies()[2]).toEqual({ revision: 1, response: "It shifts left" });
    expect(await screen.findByText("It shifts left")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Not yet" }).getAttribute("aria-pressed")).toBe("false");
  });

  it("goes back to the earlier try when trying again is cancelled", async () => {
    const user = userEvent.setup();
    render(
      <Practice
        practice={{ revision: 1, question: QUESTION, myAttempt: { response: "It shifts left", selfAssessment: "got_it" }, answer: TEACHER_ANSWER }}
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
    render(<Practice practice={untried} />);

    await user.type(answerField(), "It shifts left");
    await user.click(compareButton());

    expect(showToast).toHaveBeenCalledWith("You're offline. Try again when you're connected.");
    expect(answerField().value).toBe("It shifts left");
    expect(refresh).not.toHaveBeenCalled();
  });

  it("reloads with a notice when the teacher changed the question", async () => {
    const user = userEvent.setup();
    callApi.mockResolvedValueOnce({ ok: false, failure: { status: 409, code: "conflict", message: "Changed" } });
    render(<Practice practice={untried} />);

    await user.type(answerField(), "It shifts left");
    await user.click(compareButton());

    expect(showToast).toHaveBeenCalledWith("Your teacher changed this question");
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("keeps the draft when the card moves to the other layout", async () => {
    const user = userEvent.setup();
    render(<Practice practice={untried} />);

    await user.type(answerField(), "Fewer moles on the left");
    await user.click(screen.getByRole("button", { name: "Resize" }));

    expect(answerField().value).toBe("Fewer moles on the left");
    expect(screen.getAllByRole("region", { name: "Try a new example" })).toHaveLength(1);
  });

  it("pauses the lecture, blocks sending while listening, and adds what was said to the typed draft", async () => {
    const user = userEvent.setup();
    const onListeningStart = vi.fn();
    render(<Practice practice={untried} onListeningStart={onListeningStart} />);

    await user.type(answerField(), "It shifts");
    await user.click(screen.getByRole("button", { name: "Say your answer" }));

    expect(onListeningStart).toHaveBeenCalledOnce();
    expect(compareButton().disabled).toBe(true);

    transcribeTo("to the left");
    await user.click(screen.getByRole("button", { name: "Stop" }));
    await finishRecording();

    expect(answerField().value).toBe("It shifts to the left");
    expect(compareButton().disabled).toBe(false);
  });

  it("drops a transcript that arrives after the answer was sent", async () => {
    const user = userEvent.setup();
    render(<Practice practice={untried} />);
    await user.type(answerField(), "It shifts left");
    await user.click(screen.getByRole("button", { name: "Say your answer" }));
    await user.click(screen.getByRole("button", { name: "Stop" }));
    const recording = mic.callbacks!;

    callApi.mockResolvedValueOnce({ ok: false, failure: { status: null, code: null, message: "unreachable" } });
    await user.click(compareButton());
    transcribeTo("and also right");
    await act(async () => recording.onRecorded(new Blob(["speech"])));

    expect(answerField().value).toBe("It shifts left");
  });

  it("stops the mic when the teacher's answer is revealed", async () => {
    const user = userEvent.setup();
    let reply: (value: ApiCall<unknown>) => void = () => {};
    callApi.mockImplementationOnce(() => new Promise((resolve) => (reply = resolve)));
    render(<Practice practice={untried} />);
    await user.type(answerField(), "It shifts left");
    await user.click(compareButton());
    await user.click(screen.getByRole("button", { name: "Say your answer" }));
    const releasesBeforeReveal = mic.releases;

    await act(async () =>
      reply({
        ok: true,
        data: { practice: { revision: 1, question: QUESTION, myAttempt: { response: "It shifts left", selfAssessment: null }, answer: TEACHER_ANSWER } },
      }),
    );

    expect(await screen.findByText(TEACHER_ANSWER)).toBeTruthy();
    expect(mic.releases).toBeGreaterThan(releasesBeforeReveal);
  });
});
