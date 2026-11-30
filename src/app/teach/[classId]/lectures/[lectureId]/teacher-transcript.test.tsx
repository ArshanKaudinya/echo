// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { KeyMoment } from "@/contracts/moments";
import { ToastProvider } from "@/components/ui/toast";
import { getMessages } from "@/i18n/messages";
import { TeacherTranscript } from "./teacher-transcript";

const { callApi, refresh } = vi.hoisted(() => ({ callApi: vi.fn(), refresh: vi.fn() }));
vi.mock("@/app/call-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/app/call-api")>()),
  callApi,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.open = false;
  };
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const LECTURE_ID = "5f0c9e1a-2b3d-4c5e-8f60-718293a4b5c6";
const copy = getMessages("en");

const lines = [
  { id: "9a3e1c52-7b1d-4f0e-8c6a-1b2d3e4f5a01", startMs: 5_000, endMs: 40_000, text: "Good morning, everyone.", askCount: 0 },
  { id: "9a3e1c52-7b1d-4f0e-8c6a-1b2d3e4f5a02", startMs: 40_000, endMs: 75_000, text: "We are heterotrophs.", askCount: 1 },
  { id: "9a3e1c52-7b1d-4f0e-8c6a-1b2d3e4f5a03", startMs: 760_000, endMs: 785_000, text: "Chlorophyll traps sunlight.", askCount: 10 },
];

function renderTranscript({ focusedLineId = null, keyMoments = [] }: { focusedLineId?: string | null; keyMoments?: KeyMoment[] }) {
  return render(
    <ToastProvider>
      <TeacherTranscript
        lectureId={LECTURE_ID}
        lines={lines}
        audio={[]}
        keyMoments={keyMoments}
        focusedLineId={focusedLineId}
        copy={copy}
      />
    </ToastProvider>,
  );
}

describe("TeacherTranscript", () => {
  it("shows each line's time and how many doubts it drew", () => {
    renderTranscript({});

    const transcript = screen.getByRole("region", { name: "Transcript" });
    expect(transcript.textContent).toContain("0:05Good morning, everyone.");
    expect(screen.getByText("1 doubt")).toBeDefined();
    expect(screen.getByText("10 doubts")).toBeDefined();
    expect(screen.queryByText("0 doubts")).toBeNull();
  });

  it("marks the focused line and scrolls it into view", () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    renderTranscript({ focusedLineId: "9a3e1c52-7b1d-4f0e-8c6a-1b2d3e4f5a03" });

    const focused = screen.getByText("Chlorophyll traps sunlight.").closest("[aria-current]");
    expect(focused?.getAttribute("aria-current")).toBe("true");
    expect(scrollIntoView).toHaveBeenCalledOnce();
    expect(scrollIntoView.mock.contexts[0]).toBe(focused);
  });

  it("ignores a line id that is not in this lecture", () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    renderTranscript({ focusedLineId: "not-a-line" });

    expect(document.querySelector("[aria-current]")).toBeNull();
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it("says when there is no transcript yet", () => {
    render(
      <TeacherTranscript lectureId={LECTURE_ID} lines={[]} audio={[]} keyMoments={[]} focusedLineId={null} copy={copy} />,
    );

    expect(screen.getByText("No transcript yet.")).toBeDefined();
  });

  it("labels the line a titled key moment falls in, and not an untitled one", () => {
    renderTranscript({
      keyMoments: [
        { id: "m1", atMs: 41_000, title: "What heterotrophs are" },
        { id: "m2", atMs: 760_000, title: null },
      ],
    });

    expect(screen.getByRole("button", { name: /We are heterotrophs\. Key moment: What heterotrophs are/ })).toBeDefined();
    expect(screen.getByRole("button", { name: "Chlorophyll traps sunlight." })).toBeDefined();
  });

  it("makes any line a key moment with a title", async () => {
    const user = userEvent.setup();
    callApi.mockResolvedValueOnce({ ok: true, data: { moment: { id: "m1", atMs: 760_000, title: "Chlorophyll" } } });
    renderTranscript({});

    await user.click(screen.getByRole("button", { name: "Chlorophyll traps sunlight." }));
    const sheet = screen.getByRole("dialog", { name: "Make a key moment at 12:40" });
    await user.type(within(sheet).getByRole("textbox", { name: "Title students see" }), "Chlorophyll");
    await user.click(within(sheet).getByRole("button", { name: "Save" }));

    expect(callApi).toHaveBeenCalledWith(
      `/api/lectures/${LECTURE_ID}/moments`,
      { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ atMs: 760_000, title: "Chlorophyll" }) },
      expect.anything(),
    );
    await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
    expect(within(screen.getByRole("status")).getByText("Key moment saved.")).toBeDefined();
  });

  it("asks for a title instead of saving an empty one", async () => {
    const user = userEvent.setup();
    renderTranscript({});

    await user.click(screen.getByRole("button", { name: "Good morning, everyone." }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Save" }));

    expect(within(screen.getByRole("dialog")).getByRole("alert").textContent).toBe("Give the moment a title.");
    expect(callApi).not.toHaveBeenCalled();
  });

  it("explains the limit instead of offering a fourth titled moment", async () => {
    const user = userEvent.setup();
    renderTranscript({
      keyMoments: [
        { id: "m1", atMs: 5_000, title: "Hello" },
        { id: "m2", atMs: 40_000, title: "Heterotrophs" },
        { id: "m3", atMs: 760_000, title: "Chlorophyll" },
      ],
    });

    await user.click(screen.getByRole("button", { name: /Good morning, everyone\./ }));

    const sheet = screen.getByRole("dialog");
    expect(
      within(sheet).getByText("You have 3 titled key moments, the most students see. Delete one to add another."),
    ).toBeDefined();
    expect(within(sheet).queryByRole("textbox")).toBeNull();
  });
});
