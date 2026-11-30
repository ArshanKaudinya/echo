// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ApiCall } from "@/app/call-api";
import type { AudioChunk } from "@/contracts/lines";
import type { TeacherClassDoubt, TeacherClassDoubtResponse } from "@/contracts/teacher";
import { ToastProvider } from "@/components/ui/toast";
import { ClassDoubtChecklist } from "./class-doubt-checklist";

const { callApi, refresh } = vi.hoisted(() => ({ callApi: vi.fn(), refresh: vi.fn() }));
vi.mock("@/app/call-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/app/call-api")>()),
  callApi,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const play = vi.fn(() => Promise.resolve());

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.open = false;
  };
  HTMLMediaElement.prototype.play = play;
  HTMLMediaElement.prototype.pause = () => {};
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const OLD = "2026-01-01T00:00:00.000Z";
const REPLY = { text: "Sunlight gives the energy to make food.", repliedAt: "2026-11-21T10:00:00.000Z" };

function renderChecklist(doubts: TeacherClassDoubt[], audio: AudioChunk[] = [], lineEndsMs: Record<string, number> = {}) {
  return render(
    <ToastProvider>
      <ClassDoubtChecklist doubts={doubts} audio={audio} lineEndsMs={lineEndsMs} />
    </ToastProvider>,
  );
}

function rowTexts(): string[] {
  return screen.getAllByRole("listitem").map((row) => row.querySelector("p")?.textContent ?? "");
}

function row(text: string): HTMLElement {
  const match = screen.getAllByRole("listitem").find((item) => item.querySelector("p")?.textContent === text);
  if (!match) throw new Error(`No row for ${text}`);
  return match;
}

function discussedBox(text: string): HTMLInputElement {
  return within(row(text)).getByRole<HTMLInputElement>("checkbox", { name: "Discussed in class" });
}

function deferredCall() {
  let settle: (call: ApiCall<TeacherClassDoubtResponse>) => void = () => {};
  callApi.mockReturnValueOnce(new Promise((resolve) => (settle = resolve)));
  return (call: ApiCall<TeacherClassDoubtResponse>) => settle(call);
}

describe("ClassDoubtChecklist", () => {
  it("lists the doubts that need a reply first, most voted first, then the replied and the discussed", () => {
    renderChecklist([
      { id: "d1", text: "What is an autotroph?", line: null, voteCount: 9, cleared: true, teacherReply: null, createdAt: OLD },
      { id: "d2", text: "When do stomata close?", line: null, voteCount: 1, cleared: false, teacherReply: null, createdAt: OLD },
      { id: "d3", text: "Why do leaves need sunlight?", line: null, voteCount: 14, cleared: false, teacherReply: REPLY, createdAt: OLD },
      { id: "d4", text: "Do roots make food?", line: null, voteCount: 3, cleared: false, teacherReply: null, createdAt: OLD },
    ]);

    expect(rowTexts()).toEqual([
      "Do roots make food?",
      "When do stomata close?",
      "Why do leaves need sunlight?",
      "What is an autotroph?",
    ]);
  });

  it("shows Replied in Echo and Discussed in class as two separate states", () => {
    renderChecklist([
      { id: "d1", text: "Why do leaves need sunlight?", line: null, voteCount: 2, cleared: false, teacherReply: REPLY, createdAt: OLD },
      { id: "d2", text: "What is an autotroph?", line: null, voteCount: 1, cleared: true, teacherReply: null, createdAt: OLD },
    ]);

    const replied = row("Why do leaves need sunlight?");
    expect(within(replied).getByText("Replied in Echo")).toBeDefined();
    expect(within(replied).getByText(REPLY.text)).toBeDefined();
    expect(discussedBox("Why do leaves need sunlight?").checked).toBe(false);

    const discussed = row("What is an autotroph?");
    expect(within(discussed).queryByText("Replied in Echo")).toBeNull();
    expect(discussedBox("What is an autotroph?").checked).toBe(true);
  });

  it("ticks Discussed in class at once, sends PUT, then refreshes", async () => {
    const settle = deferredCall();
    renderChecklist([
      { id: "d1", text: "Why do leaves need sunlight?", line: null, voteCount: 14, cleared: false, teacherReply: null, createdAt: OLD },
      { id: "d2", text: "When do stomata close?", line: null, voteCount: 8, cleared: false, teacherReply: null, createdAt: OLD },
    ]);

    await userEvent.click(discussedBox("Why do leaves need sunlight?"));

    expect(discussedBox("Why do leaves need sunlight?").checked).toBe(true);
    expect(rowTexts()).toEqual(["When do stomata close?", "Why do leaves need sunlight?"]);
    expect(callApi).toHaveBeenCalledWith("/api/doubts/d1/cleared", { method: "PUT" }, expect.anything());

    settle({
      ok: true,
      data: { doubt: { id: "d1", text: "Why do leaves need sunlight?", line: null, voteCount: 14, cleared: true, teacherReply: null, createdAt: OLD } },
    });
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
  });

  it("puts the tick back and shows a toast when the server refuses", async () => {
    const settle = deferredCall();
    renderChecklist([
      { id: "d1", text: "Why do leaves need sunlight?", line: null, voteCount: 14, cleared: false, teacherReply: null, createdAt: OLD },
    ]);

    await userEvent.click(discussedBox("Why do leaves need sunlight?"));
    await act(async () => settle({ ok: false, failure: { status: null, code: null, message: "Couldn't reach Echo." } }));

    await waitFor(() => expect(discussedBox("Why do leaves need sunlight?").checked).toBe(false));
    expect(within(screen.getByRole("status")).getByText("Couldn’t update that doubt. Try again.")).toBeDefined();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("sends a reply to the class and refreshes", async () => {
    const user = userEvent.setup();
    callApi.mockResolvedValueOnce({
      ok: true,
      data: { doubt: { id: "d1", text: "Why do leaves need sunlight?", line: null, voteCount: 2, cleared: false, teacherReply: REPLY, createdAt: OLD } },
    });
    renderChecklist([
      { id: "d1", text: "Why do leaves need sunlight?", line: null, voteCount: 2, cleared: false, teacherReply: null, createdAt: OLD },
    ]);

    await user.click(screen.getByRole("button", { name: "Reply" }));
    await user.type(screen.getByRole("textbox", { name: "Your reply to the class" }), REPLY.text);

    expect(screen.getByText(`${REPLY.text.length}/600`)).toBeDefined();
    await user.click(screen.getByRole("button", { name: "Send reply" }));

    expect(callApi).toHaveBeenCalledWith(
      "/api/doubts/d1/reply",
      { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: REPLY.text }) },
      expect.anything(),
    );
    await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("asks for text instead of sending an empty reply", async () => {
    const user = userEvent.setup();
    renderChecklist([
      { id: "d1", text: "Why do leaves need sunlight?", line: null, voteCount: 2, cleared: false, teacherReply: null, createdAt: OLD },
    ]);

    await user.click(screen.getByRole("button", { name: "Reply" }));
    await user.type(screen.getByRole("textbox", { name: "Your reply to the class" }), "   ");
    await user.click(screen.getByRole("button", { name: "Send reply" }));

    expect(screen.getByRole("alert").textContent).toBe("Write a reply first.");
    expect(callApi).not.toHaveBeenCalled();
  });

  it("edits a reply from its saved text, or removes it", async () => {
    const user = userEvent.setup();
    callApi.mockResolvedValueOnce({
      ok: true,
      data: { doubt: { id: "d1", text: "Why do leaves need sunlight?", line: null, voteCount: 2, cleared: false, teacherReply: null, createdAt: OLD } },
    });
    renderChecklist([
      { id: "d1", text: "Why do leaves need sunlight?", line: null, voteCount: 2, cleared: false, teacherReply: REPLY, createdAt: OLD },
    ]);

    await user.click(screen.getByRole("button", { name: "Edit reply" }));

    expect(screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Your reply to the class" }).value).toBe(REPLY.text);
    await user.click(screen.getByRole("button", { name: "Remove reply" }));

    expect(callApi).toHaveBeenCalledWith("/api/doubts/d1/reply", { method: "DELETE" }, expect.anything());
    await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
  });

  it("hides a doubt from the class only after the teacher confirms", async () => {
    const user = userEvent.setup();
    callApi.mockResolvedValueOnce({ ok: true, data: null });
    renderChecklist([
      { id: "d1", text: "Why do leaves need sunlight?", line: null, voteCount: 2, cleared: false, teacherReply: null, createdAt: OLD },
    ]);

    await user.click(screen.getByRole("button", { name: "Hide from class" }));

    const sheet = screen.getByRole("dialog", { name: "Hide this doubt from the class?" });
    expect(within(sheet).getByText("Why do leaves need sunlight?")).toBeDefined();
    expect(callApi).not.toHaveBeenCalled();

    await user.click(within(sheet).getByRole("button", { name: "Hide from class" }));

    expect(callApi).toHaveBeenCalledWith("/api/doubts/d1", { method: "DELETE" }, expect.anything());
    await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
    expect(within(screen.getByRole("status")).getByText("Doubt hidden from the class.")).toBeDefined();
  });

  it("warns that hiding a doubt the teacher replied to deletes the reply too", async () => {
    const user = userEvent.setup();
    renderChecklist([
      {
        id: "d1",
        text: "Why do leaves need sunlight?",
        line: null,
        voteCount: 2,
        cleared: false,
        teacherReply: { text: "Sunlight is the energy.", repliedAt: OLD },
        createdAt: OLD,
      },
    ]);

    await user.click(screen.getByRole("button", { name: "Hide from class" }));

    const sheet = screen.getByRole("dialog", { name: "Hide this doubt from the class?" });
    expect(
      within(sheet).getByText("Your reply is deleted with it, so the student who asked won’t see it either."),
    ).toBeDefined();
  });

  it("marks a doubt from the last day as new, until it is discussed", () => {
    renderChecklist([
      { id: "d1", text: "Why is the leaf green?", line: null, voteCount: 2, cleared: false, teacherReply: null, createdAt: new Date().toISOString() },
      { id: "d2", text: "Why is the sky blue?", line: null, voteCount: 2, cleared: true, teacherReply: null, createdAt: new Date().toISOString() },
    ]);

    expect(within(row("Why is the leaf green?")).getByText("2 votes · new")).toBeDefined();
    expect(within(row("Why is the sky blue?")).getByText("2 votes")).toBeDefined();
  });

  it("explains the empty list", () => {
    renderChecklist([]);

    expect(screen.queryByRole("listitem")).toBeNull();
    expect(screen.getByText(/Doubts students ask the class, without their names, show up here/)).toBeDefined();
  });

  it("links each doubt's line to the transcript and plays exactly that line from its stored audio", async () => {
    const user = userEvent.setup();
    renderChecklist(
      [
        {
          id: "d1",
          text: "Why do leaves need stomata?",
          line: { id: "line-7", startMs: 40_000, text: "Leaves have tiny pores called stomata." },
          voteCount: 3,
          cleared: false,
          teacherReply: null,
          createdAt: OLD,
        },
      ],
      [
        { segmentId: "s0", startMs: 0, endMs: 30_000, audioUrl: "/audio/part-0" },
        { segmentId: "s1", startMs: 30_000, endMs: 60_000, audioUrl: "/audio/part-1" },
      ],
      { "line-7": 46_000 },
    );

    expect(
      screen.getByRole("link", { name: "0:40 Leaves have tiny pores called stomata." }).getAttribute("href"),
    ).toBe("?view=transcript&line=line-7");

    await user.click(screen.getByRole("button", { name: "Listen from 0:40" }));

    expect(play).toHaveBeenCalledOnce();
    const audio = play.mock.contexts[0] as unknown as HTMLAudioElement;
    expect(audio.src).toMatch(/\/audio\/part-1$/);
    expect(audio.currentTime).toBe(10);
    expect(screen.getByRole("button", { name: "Stop listening" })).toBeDefined();
  });

  it("offers no Listen for a doubt whose line is gone", () => {
    renderChecklist(
      [{ id: "d1", text: "What is a black hole?", line: null, voteCount: 1, cleared: false, teacherReply: null, createdAt: OLD }],
      [{ segmentId: "s0", startMs: 0, endMs: 30_000, audioUrl: "/audio/part-0" }],
    );

    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.queryByRole("button", { name: /Listen/ })).toBeNull();
  });
});
