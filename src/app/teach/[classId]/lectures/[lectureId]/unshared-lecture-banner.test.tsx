// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ui/toast";
import { UnsharedLectureBanner } from "./unshared-lecture-banner";

const refresh = vi.fn();
const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh, push }) }));

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.removeAttribute("open");
  };
});

afterEach(cleanup);
beforeEach(() => {
  refresh.mockReset();
  push.mockReset();
});

const CLASS_ID = "0b3c7d2e-8f41-4a6b-9c5d-2e1f0a9b8c7d";
const LECTURE_ID = "5f0c7c1e-1d2a-4c8e-9a51-0d6c1f9f6a01";

function lectureReply(status: "draft" | "published") {
  return Response.json({
    lecture: {
      id: LECTURE_ID,
      classId: CLASS_ID,
      topic: "Nutrition in Plants",
      status,
      startedAt: "2026-11-10T04:30:00.000Z",
      endedAt: "2026-11-10T05:12:00.000Z",
      publishedAt: status === "published" ? "2026-11-10T06:00:00.000Z" : null,
      glossaryBuiltAt: null,
      segmentCount: 84,
    },
  });
}

describe("UnsharedLectureBanner", () => {
  it("shares a draft with the class, then says so and refreshes", async () => {
    const fetchMock = vi.fn(async () => lectureReply("published"));
    vi.stubGlobal("fetch", fetchMock);
    render(
      <ToastProvider>
        <UnsharedLectureBanner classId={CLASS_ID} lectureId={LECTURE_ID} status="draft" classLabel="Class 7-B"
          coverage={{ expectedParts: 2, receivedParts: 2, captionedParts: 2, silentParts: 0, failedParts: 0, missingPositions: [] }}
        />
      </ToastProvider>,
    );

    expect(screen.getByText("Not shared yet. Only you can see this lecture.")).toBeDefined();
    await userEvent.click(screen.getByRole("button", { name: "Share with Class 7-B" }));

    expect(fetchMock).toHaveBeenCalledWith(`/api/lectures/${LECTURE_ID}/publish`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ acceptGaps: false }),
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(await screen.findByRole("status")).toHaveProperty("textContent", "Shared with Class 7-B.");
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("names a missing part and shares with the gap only after the teacher confirms", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async () => lectureReply("published"));
    vi.stubGlobal("fetch", fetchMock);
    render(
      <ToastProvider>
        <UnsharedLectureBanner classId={CLASS_ID} lectureId={LECTURE_ID} status="draft" classLabel="Class 7-B"
          coverage={{ expectedParts: 5, receivedParts: 4, captionedParts: 3, silentParts: 1, failedParts: 0, missingPositions: [2] }}
        />
      </ToastProvider>,
    );

    expect(within(screen.getByRole("list")).getByText("Part 3 of 5 is missing")).toBeDefined();
    expect(within(screen.getByRole("list")).getByText("1 part had no speech")).toBeDefined();
    await user.click(screen.getByRole("button", { name: "Share with Class 7-B" }));
    const dialog = screen.getByRole("dialog", { name: "Share with gaps?" });
    expect(within(dialog).getByText("Part 3 of 5 is missing")).toBeDefined();
    expect(fetchMock).not.toHaveBeenCalled();

    await user.click(within(dialog).getByRole("button", { name: "Share with gaps" }));

    expect(fetchMock).toHaveBeenCalledWith(`/api/lectures/${LECTURE_ID}/publish`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ acceptGaps: true }),
    });
    await vi.waitFor(() => expect(refresh).toHaveBeenCalledOnce());
  });

  it("keeps the draft when the teacher backs out of sharing with gaps", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    render(
      <ToastProvider>
        <UnsharedLectureBanner classId={CLASS_ID} lectureId={LECTURE_ID} status="draft" classLabel="Class 7-B"
          coverage={{ expectedParts: 2, receivedParts: 2, captionedParts: 1, silentParts: 0, failedParts: 1, missingPositions: [] }}
        />
      </ToastProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Share with Class 7-B" }));
    await user.click(screen.getByRole("button", { name: "Keep checking" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("shares a draft whose only odd part had no speech without asking", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async () => lectureReply("published"));
    vi.stubGlobal("fetch", fetchMock);
    render(
      <ToastProvider>
        <UnsharedLectureBanner classId={CLASS_ID} lectureId={LECTURE_ID} status="draft" classLabel="Class 7-B"
          coverage={{ expectedParts: 2, receivedParts: 2, captionedParts: 1, silentParts: 1, failedParts: 0, missingPositions: [] }}
        />
      </ToastProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Share with Class 7-B" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(fetchMock).toHaveBeenCalledWith(`/api/lectures/${LECTURE_ID}/publish`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ acceptGaps: false }),
    });
  });

  it("shows the server's message when the embeddings key is not set, and keeps the draft", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json(
          { error: { code: "key_not_set", message: "Embeddings key not set (GEMINI_API_KEY). It stays a draft." } },
          { status: 503 },
        ),
      ),
    );
    render(
      <ToastProvider>
        <UnsharedLectureBanner classId={CLASS_ID} lectureId={LECTURE_ID} status="draft" classLabel="Class 7-B"
          coverage={{ expectedParts: 2, receivedParts: 2, captionedParts: 2, silentParts: 0, failedParts: 0, missingPositions: [] }}
        />
      </ToastProvider>,
    );

    await userEvent.click(screen.getByRole("button", { name: "Share with Class 7-B" }));

    expect((await screen.findByRole("alert")).textContent).toBe(
      "Embeddings key not set (GEMINI_API_KEY). It stays a draft.",
    );
    expect(refresh).not.toHaveBeenCalled();
  });

  it("finishes a recording that was left open", async () => {
    const fetchMock = vi.fn(async () => lectureReply("draft"));
    vi.stubGlobal("fetch", fetchMock);
    render(
      <ToastProvider>
        <UnsharedLectureBanner classId={CLASS_ID} lectureId={LECTURE_ID} status="recording" classLabel="Class 7-B"
          coverage={{ expectedParts: 2, receivedParts: 2, captionedParts: 2, silentParts: 0, failedParts: 0, missingPositions: [] }}
        />
      </ToastProvider>,
    );

    expect(screen.getByText("This recording was never finished.")).toBeDefined();
    await userEvent.click(screen.getByRole("button", { name: "Finish recording" }));

    expect(fetchMock).toHaveBeenCalledWith(`/api/lectures/${LECTURE_ID}/end`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recordedParts: 0 }),
    });
    await vi.waitFor(() => expect(refresh).toHaveBeenCalledOnce());
  });

  it("offers no discard while the lecture is still recording", () => {
    render(
      <ToastProvider>
        <UnsharedLectureBanner classId={CLASS_ID} lectureId={LECTURE_ID} status="recording" classLabel="Class 7-B"
          coverage={{ expectedParts: 2, receivedParts: 2, captionedParts: 2, silentParts: 0, failedParts: 0, missingPositions: [] }}
        />
      </ToastProvider>,
    );

    expect(screen.queryByRole("button", { name: "Discard draft" })).toBeNull();
  });

  it("discards a draft after the teacher confirms, then goes back to the class", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);
    render(
      <ToastProvider>
        <UnsharedLectureBanner classId={CLASS_ID} lectureId={LECTURE_ID} status="draft" classLabel="Class 7-B"
          coverage={{ expectedParts: 2, receivedParts: 2, captionedParts: 2, silentParts: 0, failedParts: 0, missingPositions: [] }}
        />
      </ToastProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Discard draft" }));
    const dialog = screen.getByRole("dialog", { name: "Discard this draft?" });
    expect(
      within(dialog).getByText("The audio and its transcript will be deleted. Students never saw it. This can't be undone."),
    ).toBeDefined();
    expect(fetchMock).not.toHaveBeenCalled();

    await user.click(within(dialog).getByRole("button", { name: "Discard draft" }));

    expect(fetchMock).toHaveBeenCalledWith(`/api/lectures/${LECTURE_ID}`, { method: "DELETE" });
    await vi.waitFor(() => expect(push).toHaveBeenCalledWith(`/teach/${CLASS_ID}`));
  });

  it("keeps the draft when the teacher backs out of discarding", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    render(
      <ToastProvider>
        <UnsharedLectureBanner classId={CLASS_ID} lectureId={LECTURE_ID} status="draft" classLabel="Class 7-B"
          coverage={{ expectedParts: 2, receivedParts: 2, captionedParts: 2, silentParts: 0, failedParts: 0, missingPositions: [] }}
        />
      </ToastProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Discard draft" }));
    await user.click(screen.getByRole("button", { name: "Keep it" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("says how many parts lack a transcript and retries captions from the stored audio", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async () => Response.json({ coverage: { expectedParts: 3, receivedParts: 3, captionedParts: 3, silentParts: 0, failedParts: 0, missingPositions: [] } }));
    vi.stubGlobal("fetch", fetchMock);
    render(
      <ToastProvider>
        <UnsharedLectureBanner
          classId={CLASS_ID}
          lectureId={LECTURE_ID}
          status="draft"
          classLabel="Class 7-B"
          coverage={{ expectedParts: 3, receivedParts: 3, captionedParts: 1, silentParts: 0, failedParts: 2, missingPositions: [] }}
        />
      </ToastProvider>,
    );

    expect(within(screen.getByRole("list")).getByText("2 parts have no captions")).toBeDefined();
    await user.click(screen.getByRole("button", { name: "Retry captions" }));

    expect(fetchMock).toHaveBeenCalledWith(`/api/lectures/${LECTURE_ID}/retranscribe`, { method: "POST" });
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("offers no Share for a draft with no recorded audio", () => {
    render(
      <ToastProvider>
        <UnsharedLectureBanner
          classId={CLASS_ID}
          lectureId={LECTURE_ID}
          status="draft"
          classLabel="Class 7-B"
          coverage={{ expectedParts: 0, receivedParts: 0, captionedParts: 0, silentParts: 0, failedParts: 0, missingPositions: [] }}
        />
      </ToastProvider>,
    );

    expect(screen.getByRole("button", { name: "Share with Class 7-B" }).hasAttribute("disabled")).toBe(true);
    expect(screen.getByText("This recording has no audio, so there's nothing to share. Discard it.")).toBeDefined();
  });

  it("shows the server's message when discarding fails, and keeps the sheet open", async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({ error: { code: "conflict", message: "Shared lectures can't be discarded." } }, { status: 409 }),
      ),
    );
    render(
      <ToastProvider>
        <UnsharedLectureBanner classId={CLASS_ID} lectureId={LECTURE_ID} status="draft" classLabel="Class 7-B"
          coverage={{ expectedParts: 2, receivedParts: 2, captionedParts: 2, silentParts: 0, failedParts: 0, missingPositions: [] }}
        />
      </ToastProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Discard draft" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Discard draft" }));

    expect((await screen.findByRole("alert")).textContent).toBe("Shared lectures can't be discarded.");
    expect(screen.getByRole("dialog", { name: "Discard this draft?" })).toBeDefined();
    expect(push).not.toHaveBeenCalled();
  });
});
