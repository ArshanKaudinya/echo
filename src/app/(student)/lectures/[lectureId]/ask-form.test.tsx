// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { HoldToTalkCallbacks, MicPhase } from "@/app/_shared/use-hold-to-talk";
import type { LineRef } from "@/contracts/lines";
import { ToastProvider } from "@/components/ui/toast";
import { AskForm } from "./ask-form";

const mic = vi.hoisted(() => ({
  phase: "idle" as MicPhase,
  callbacks: null as HoldToTalkCallbacks | null,
  press: vi.fn(),
  release: vi.fn(),
}));

vi.mock("@/app/_shared/use-hold-to-talk", () => ({
  useHoldToTalk: (callbacks: HoldToTalkCallbacks) => {
    mic.callbacks = callbacks;
    return { phase: mic.phase, press: mic.press, release: mic.release };
  },
}));

afterEach(() => {
  cleanup();
  mic.phase = "idle";
  mic.callbacks = null;
  mic.press.mockReset();
  mic.release.mockReset();
});

const CLASS_ID = "5b0e7c1e-0000-4a5b-9c3d-00000000000c";

const chlorophyllLine: LineRef = {
  id: "5b0e7c1e-2222-4a5b-9c3d-000000000002",
  startMs: 760_000,
  text: "Chlorophyll traps sunlight.",
};

function renderForm(props: { contextLine?: LineRef | null; onAsk?: (text: string, heardText: string) => void } = {}) {
  return render(
    <ToastProvider>
      <AskForm classId={CLASS_ID} contextLine={props.contextLine ?? null} shape="bar" onAsk={props.onAsk ?? vi.fn()} />
    </ToastProvider>,
  );
}

describe("AskForm", () => {
  it("shows the mic while the input is empty and Ask once there is text", async () => {
    const user = userEvent.setup();
    renderForm();

    expect(screen.getByRole("button", { name: "Speak your doubt" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Ask" })).toBeNull();

    await user.type(screen.getByRole("textbox", { name: "Your doubt" }), "Why green?");

    expect(screen.getByRole("button", { name: "Ask" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Speak your doubt" })).toBeNull();
  });

  it("keeps the mic when the input holds only spaces", async () => {
    const user = userEvent.setup();
    renderForm();

    await user.type(screen.getByRole("textbox", { name: "Your doubt" }), "   ");

    expect(screen.getByRole("button", { name: "Speak your doubt" })).toBeTruthy();
  });

  it("asks the trimmed question on Enter and clears the input", async () => {
    const user = userEvent.setup();
    const onAsk = vi.fn();
    renderForm({ onAsk });
    const input = screen.getByRole("textbox", { name: "Your doubt" });

    await user.type(input, "  Why green?  {Enter}");

    expect(onAsk).toHaveBeenCalledWith("Why green?", "");
    expect((input as HTMLInputElement).value).toBe("");
  });

  it("invites a general doubt without a context line", () => {
    renderForm();

    expect(screen.getByRole("textbox", { name: "Your doubt" }).getAttribute("placeholder")).toBe("Ask a doubt…");
  });

  it("names the context line's time in the placeholder", () => {
    renderForm({ contextLine: chlorophyllLine });

    expect(screen.getByRole("textbox", { name: "Your doubt" }).getAttribute("placeholder")).toBe("Ask about 12:40…");
  });

  it("focuses the input when the student picks a line to ask about", () => {
    const { rerender } = renderForm();
    expect(document.activeElement).toBe(document.body);

    rerender(
      <ToastProvider>
        <AskForm classId={CLASS_ID} contextLine={chlorophyllLine} shape="bar" onAsk={vi.fn()} />
      </ToastProvider>,
    );

    expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "Your doubt" }));
  });

  it("starts listening on a tap and says so", async () => {
    const user = userEvent.setup();
    renderForm();

    await user.click(screen.getByRole("button", { name: "Speak your doubt" }));

    expect(mic.press).toHaveBeenCalledOnce();
    expect(screen.getByRole("status").textContent).toBe("Listening… speak your doubt");
  });

  it("stops listening on the next tap", async () => {
    const user = userEvent.setup();
    mic.phase = "recording";
    renderForm();

    const stop = screen.getByRole("button", { name: "Stop" });
    expect(stop.getAttribute("aria-pressed")).toBe("true");
    await user.click(stop);

    expect(mic.release).toHaveBeenCalledOnce();
  });

  it("puts the corrected transcript into the input and sends the raw one with the question", async () => {
    const user = userEvent.setup();
    let finishTranscribing: (response: Response) => void = () => {};
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>((resolve) => (finishTranscribing = resolve))),
    );
    const onAsk = vi.fn();
    renderForm({ onAsk });
    const input = screen.getByRole("textbox", { name: "Your doubt" });

    act(() => mic.callbacks?.onRecorded(new Blob(["audio"], { type: "audio/webm" })));

    expect(input.getAttribute("placeholder")).toBe("Writing down your doubt…");
    expect(input.hasAttribute("readonly")).toBe(true);

    await act(async () =>
      finishTranscribing(
        Response.json({
          heardText: "why is chlorofil green",
          correctedText: "Why is chlorophyll green?",
        }),
      ),
    );

    expect((input as HTMLInputElement).value).toBe("Why is chlorophyll green?");
    expect(input.hasAttribute("readonly")).toBe(false);
    await user.click(screen.getByRole("button", { name: "Ask" }));
    expect(onAsk).toHaveBeenCalledWith("Why is chlorophyll green?", "why is chlorofil green");
  });

  it("asks the student to type when the speech-to-text key is missing", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json(
          { error: { code: "key_not_set", message: "Speech-to-text key not set (DEEPGRAM_API_KEY)." } },
          { status: 503 },
        ),
      ),
    );
    renderForm();

    await act(async () => mic.callbacks?.onRecorded(new Blob(["audio"], { type: "audio/webm" })));

    expect(screen.getByRole("status").textContent).toBe("Speech-to-text key not set, so type your doubt instead.");
  });

  it("says to wait when the student is transcribing too often", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({ error: { code: "rate_limited", message: "Too many requests." } }, { status: 429 }),
      ),
    );
    renderForm();

    await act(async () => mic.callbacks?.onRecorded(new Blob(["audio"], { type: "audio/webm" })));

    expect(screen.getByRole("status").textContent).toBe("Too many questions at once. Wait a minute and ask again.");
  });

  it("says the student is offline when the recording never reached Echo", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );
    renderForm();

    await act(async () => mic.callbacks?.onRecorded(new Blob(["audio"], { type: "audio/webm" })));

    expect(screen.getByRole("status").textContent).toBe("You're offline. Ask again when you're back online.");
  });

  it("shows Echo's own message for a failure it has no copy for", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json(
          { error: { code: "invalid_request", message: "That recording is too long. Ask a shorter question." } },
          { status: 413 },
        ),
      ),
    );
    renderForm();

    await act(async () => mic.callbacks?.onRecorded(new Blob(["audio"], { type: "audio/webm" })));

    expect(screen.getByRole("status").textContent).toBe("That recording is too long. Ask a shorter question.");
  });

  it("says when it heard nothing", () => {
    renderForm();

    act(() => mic.callbacks?.onNoSpeech());

    expect(screen.getByRole("status").textContent).toBe("I didn't catch that. Try again, a little closer.");
  });

  it("explains a blocked microphone", () => {
    renderForm();

    act(() => mic.callbacks?.onNotice("permission_denied"));

    expect(screen.getByRole("status").textContent).toBe("Couldn't hear you. Check microphone access.");
  });

  it("explains a browser without voice input", () => {
    renderForm();

    act(() => mic.callbacks?.onNotice("unsupported"));

    expect(screen.getByRole("status").textContent).toBe("Voice input isn't available in this browser. Try Chrome.");
  });
});
