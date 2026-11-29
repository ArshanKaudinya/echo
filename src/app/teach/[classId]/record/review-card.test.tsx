// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ui/toast";
import { recordingCoverageOf } from "./recording-coverage";
import { ReviewCard, type ReviewActions } from "./review-card";

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.removeAttribute("open");
  };
});

afterEach(cleanup);

function reviewActions(overrides: Partial<ReviewActions> = {}): ReviewActions {
  return {
    share: vi.fn(async () => true),
    saveDraft: vi.fn(),
    discard: vi.fn(async () => true),
    retryCaptions: vi.fn(async () => true),
    retryRefusedParts: vi.fn(),
    leaveOutRefusedParts: vi.fn(async () => {}),
    ...overrides,
  };
}

function coverageLines(): (string | null)[] {
  return within(screen.getByRole("list")).getAllByRole("listitem").map((item) => item.textContent);
}

const threeCaptionedParts = recordingCoverageOf(
  [
    { position: 0, startMs: 0, endMs: 30_000, state: { kind: "uploaded", transcription: "transcribed" } },
    { position: 1, startMs: 30_000, endMs: 60_000, state: { kind: "uploaded", transcription: "transcribed" } },
    { position: 2, startMs: 60_000, endMs: 75_000, state: { kind: "uploaded", transcription: "transcribed" } },
  ],
  null,
);

describe("ReviewCard", () => {
  it("shares a fully received lecture without asking again", async () => {
    const user = userEvent.setup();
    const actions = reviewActions();
    render(
      <ToastProvider>
        <ReviewCard classroomLabel="Class 7-B · Science" classroomName="Class 7-B" coverage={threeCaptionedParts} error={null} actions={actions} />
      </ToastProvider>,
    );

    expect(coverageLines()).toEqual(["3 of 3 parts received", "3 of 3 with captions"]);
    expect(screen.queryByRole("button", { name: "Retry captions" })).toBeNull();

    await user.click(screen.getByRole("button", { name: "Share with Class 7-B" }));

    expect(actions.share).toHaveBeenCalledOnce();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(await screen.findByRole("status")).toHaveProperty("textContent", "Shared with Class 7-B.");
  });

  it("names the missing middle part and asks before sharing with the gap", async () => {
    const user = userEvent.setup();
    const actions = reviewActions();
    const coverage = recordingCoverageOf(
      [
        { position: 0, startMs: 0, endMs: 30_000, state: { kind: "uploaded", transcription: "transcribed" } },
        { position: 1, startMs: 30_000, endMs: 60_000, state: { kind: "left_out" } },
        { position: 2, startMs: 60_000, endMs: 75_000, state: { kind: "uploaded", transcription: "transcribed" } },
      ],
      null,
    );
    render(
      <ToastProvider>
        <ReviewCard classroomLabel="Class 7-B · Science" classroomName="Class 7-B" coverage={coverage} error={null} actions={actions} />
      </ToastProvider>,
    );

    expect(coverageLines()).toEqual(["2 of 3 parts received", "2 of 3 with captions", "Missing: 0:30–1:00"]);

    await user.click(screen.getByRole("button", { name: "Share with Class 7-B" }));
    expect(actions.share).not.toHaveBeenCalled();
    const dialog = screen.getByRole("dialog", { name: "Share with gaps?" });
    expect(dialog.textContent).toContain("Students will get 2 of the 3 recorded parts.");
    expect(dialog.textContent).toContain("Missing: 0:30–1:00");

    await user.click(screen.getByRole("button", { name: "Share with gaps" }));

    expect(actions.share).toHaveBeenCalledOnce();
  });

  it("offers to retry captions when a part failed transcription, and warns before sharing it uncaptioned", async () => {
    const user = userEvent.setup();
    const actions = reviewActions();
    const coverage = recordingCoverageOf(
      [
        { position: 0, startMs: 0, endMs: 30_000, state: { kind: "uploaded", transcription: "transcribed" } },
        { position: 1, startMs: 30_000, endMs: 45_000, state: { kind: "uploaded", transcription: "failed" } },
      ],
      null,
    );
    render(
      <ToastProvider>
        <ReviewCard classroomLabel="Class 7-B · Science" classroomName="Class 7-B" coverage={coverage} error={null} actions={actions} />
      </ToastProvider>,
    );

    expect(coverageLines()).toEqual(["2 of 2 parts received", "1 of 2 with captions"]);

    await user.click(screen.getByRole("button", { name: "Retry captions" }));
    expect(actions.retryCaptions).toHaveBeenCalledOnce();

    await user.click(screen.getByRole("button", { name: "Share with Class 7-B" }));
    expect(screen.getByRole("dialog", { name: "Share with gaps?" }).textContent).toContain(
      "1 part has no captions: students can play it but can't read it or ask doubts about it.",
    );
    expect(actions.share).not.toHaveBeenCalled();
  });

  it("offers only Discard when no part reached Echo", () => {
    const coverage = recordingCoverageOf(
      [{ position: 0, startMs: 0, endMs: 30_000, state: { kind: "left_out" } }],
      null,
    );
    render(
      <ToastProvider>
        <ReviewCard classroomLabel="Class 7-B · Science" classroomName="Class 7-B" coverage={coverage} error={null} actions={reviewActions()} />
      </ToastProvider>,
    );

    expect(screen.getByText("None of this recording reached Echo, so there's nothing to share. Discard it and record again.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Share with Class 7-B" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Save as draft" })).toBeNull();
    expect(screen.getByRole("button", { name: "Discard" })).toBeTruthy();
  });

  it("keeps Share disabled while a part is still sending", () => {
    const coverage = recordingCoverageOf(
      [
        { position: 0, startMs: 0, endMs: 30_000, state: { kind: "uploaded", transcription: "transcribed" } },
        { position: 1, startMs: 30_000, endMs: 60_000, state: { kind: "retrying", attempt: 5, retryInMs: 16_000, message: "offline" } },
      ],
      null,
    );
    render(
      <ToastProvider>
        <ReviewCard classroomLabel="Class 7-B · Science" classroomName="Class 7-B" coverage={coverage} error={null} actions={reviewActions()} />
      </ToastProvider>,
    );

    expect(coverageLines()).toEqual([
      "1 of 2 parts received",
      "1 of 2 with captions",
      "Missing: 0:30–1:00",
      "1 part still sending",
    ]);
    expect(screen.getByRole("button", { name: "Share with Class 7-B" })).toHaveProperty("disabled", true);
    expect(screen.getByRole("button", { name: "Save as draft" })).toHaveProperty("disabled", false);
  });

  it("lets the teacher retry refused parts, or leave them out after confirming", async () => {
    const user = userEvent.setup();
    const actions = reviewActions();
    const coverage = recordingCoverageOf(
      [
        { position: 0, startMs: 0, endMs: 30_000, state: { kind: "uploaded", transcription: "transcribed" } },
        { position: 1, startMs: 30_000, endMs: 40_000, state: { kind: "rejected", message: "That recording is empty." } },
      ],
      null,
    );
    render(
      <ToastProvider>
        <ReviewCard classroomLabel="Class 7-B · Science" classroomName="Class 7-B" coverage={coverage} error={null} actions={actions} />
      </ToastProvider>,
    );

    expect(
      screen.getByText("1 part wasn't accepted: That recording is empty. It's still saved on this device."),
    ).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Retry unsent parts" }));
    expect(actions.retryRefusedParts).toHaveBeenCalledOnce();

    await user.click(screen.getByRole("button", { name: "Leave them out" }));
    expect(actions.leaveOutRefusedParts).not.toHaveBeenCalled();
    const dialog = screen.getByRole("dialog", { name: "Leave out the unsent part?" });
    await user.click(within(dialog).getByRole("button", { name: "Leave them out" }));

    expect(actions.leaveOutRefusedParts).toHaveBeenCalledOnce();
  });

  it("asks for confirmation in the app before discarding", async () => {
    const user = userEvent.setup();
    const actions = reviewActions();
    render(
      <ToastProvider>
        <ReviewCard classroomLabel="Class 7-B · Science" classroomName="Class 7-B" coverage={threeCaptionedParts} error={null} actions={actions} />
      </ToastProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Discard" }));
    expect(actions.discard).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog", { name: "Discard this recording?" })).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Discard recording" }));

    expect(actions.discard).toHaveBeenCalledOnce();
    expect(await screen.findByRole("status")).toHaveProperty("textContent", "Recording discarded.");
  });

  it("keeps the lecture when the teacher changes their mind", async () => {
    const user = userEvent.setup();
    const actions = reviewActions();
    render(
      <ToastProvider>
        <ReviewCard classroomLabel="Class 7-B · Science" classroomName="Class 7-B" coverage={threeCaptionedParts} error={null} actions={actions} />
      </ToastProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Discard" }));
    await user.click(screen.getByRole("button", { name: "Keep it" }));

    expect(actions.discard).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("shows why sharing failed", () => {
    render(
      <ToastProvider>
        <ReviewCard
          classroomLabel="Class 7-B · Science"
          classroomName="Class 7-B"
          coverage={threeCaptionedParts}
          error="This lecture has no recorded parts, so there's nothing to share."
          actions={reviewActions({ share: async () => false })}
        />
      </ToastProvider>,
    );

    expect(screen.getByRole("alert").textContent).toBe("This lecture has no recorded parts, so there's nothing to share.");
  });
});
