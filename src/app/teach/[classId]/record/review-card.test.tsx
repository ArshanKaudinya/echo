// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ui/toast";
import type { LectureCoverage } from "@/contracts/teacher";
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

const nothingOnDevice = { sending: 0, refused: null };

const threeCaptionedParts: LectureCoverage = {
  expectedParts: 3,
  receivedParts: 3,
  captionedParts: 3,
  silentParts: 0,
  failedParts: 0,
  missingPositions: [],
};

function renderReview({
  coverage,
  device = nothingOnDevice,
  interruption = null,
  error = null,
  actions = reviewActions(),
}: {
  coverage: LectureCoverage;
  device?: { sending: number; refused: { count: number; reason: string } | null };
  interruption?: "microphone_ended" | "recorder_failed" | null;
  error?: string | null;
  actions?: ReviewActions;
}) {
  render(
    <ToastProvider>
      <ReviewCard
        classroomLabel="Class 7-B · Science"
        classroomName="Class 7-B"
        coverage={coverage}
        device={device}
        interruption={interruption}
        error={error}
        actions={actions}
      />
    </ToastProvider>,
  );
  return actions;
}

describe("ReviewCard", () => {
  it("shares a fully received lecture without asking again", async () => {
    const user = userEvent.setup();
    const actions = renderReview({ coverage: threeCaptionedParts });

    expect(coverageLines()).toEqual(["3 of 3 parts received"]);
    expect(screen.queryByRole("button", { name: "Retry captions" })).toBeNull();

    await user.click(screen.getByRole("button", { name: "Share with Class 7-B" }));

    expect(actions.share).toHaveBeenCalledExactlyOnceWith(false);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(await screen.findByRole("status")).toHaveProperty("textContent", "Shared with Class 7-B.");
  });

  it("names the missing part and shares with the gap only after the teacher confirms", async () => {
    const user = userEvent.setup();
    const actions = renderReview({
      coverage: { expectedParts: 3, receivedParts: 2, captionedParts: 2, silentParts: 0, failedParts: 0, missingPositions: [1] },
    });

    expect(coverageLines()).toEqual(["2 of 3 parts received", "Part 2 of 3 is missing"]);

    await user.click(screen.getByRole("button", { name: "Share with Class 7-B" }));
    expect(actions.share).not.toHaveBeenCalled();
    const dialog = screen.getByRole("dialog", { name: "Share with gaps?" });
    expect(dialog.textContent).toContain("Part 2 of 3 is missing");

    await user.click(within(dialog).getByRole("button", { name: "Share with gaps" }));

    expect(actions.share).toHaveBeenCalledExactlyOnceWith(true);
  });

  it("offers to retry captions when a part has none, and counts it as a gap", async () => {
    const user = userEvent.setup();
    const actions = renderReview({
      coverage: { expectedParts: 2, receivedParts: 2, captionedParts: 1, silentParts: 0, failedParts: 1, missingPositions: [] },
    });

    expect(coverageLines()).toEqual(["2 of 2 parts received", "1 part has no captions"]);

    await user.click(screen.getByRole("button", { name: "Retry captions" }));
    expect(actions.retryCaptions).toHaveBeenCalledOnce();

    await user.click(screen.getByRole("button", { name: "Share with Class 7-B" }));
    expect(screen.getByRole("dialog", { name: "Share with gaps?" }).textContent).toContain("1 part has no captions");
    expect(actions.share).not.toHaveBeenCalled();
  });

  it("says a part had no speech without treating it as a gap", async () => {
    const user = userEvent.setup();
    const actions = renderReview({
      coverage: { expectedParts: 3, receivedParts: 3, captionedParts: 2, silentParts: 1, failedParts: 0, missingPositions: [] },
    });

    expect(coverageLines()).toEqual(["3 of 3 parts received", "1 part had no speech"]);
    expect(screen.queryByRole("button", { name: "Retry captions" })).toBeNull();

    await user.click(screen.getByRole("button", { name: "Share with Class 7-B" }));

    expect(actions.share).toHaveBeenCalledExactlyOnceWith(false);
  });

  it("says recording stopped by itself when the microphone ended", () => {
    renderReview({ coverage: threeCaptionedParts, interruption: "microphone_ended" });

    expect(
      screen.getByText(
        "Recording stopped by itself because the microphone stopped, perhaps because another app took it. Everything recorded until then is kept.",
      ),
    ).toBeTruthy();
  });

  it("offers only Discard when no part reached Echo", () => {
    renderReview({
      coverage: { expectedParts: 1, receivedParts: 0, captionedParts: 0, silentParts: 0, failedParts: 0, missingPositions: [0] },
    });

    expect(screen.getByText("None of this recording reached Echo, so there's nothing to share. Discard it and record again.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Share with Class 7-B" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Save as draft" })).toBeNull();
    expect(screen.getByRole("button", { name: "Discard" })).toBeTruthy();
  });

  it("keeps Share disabled while a part is still sending from this device", () => {
    renderReview({
      coverage: { expectedParts: 2, receivedParts: 1, captionedParts: 1, silentParts: 0, failedParts: 0, missingPositions: [1] },
      device: { sending: 1, refused: null },
    });

    expect(coverageLines()).toEqual(["1 of 2 parts received", "Part 2 of 2 is missing", "1 part still sending"]);
    expect(screen.getByRole("button", { name: "Share with Class 7-B" })).toHaveProperty("disabled", true);
    expect(screen.getByRole("button", { name: "Save as draft" })).toHaveProperty("disabled", false);
  });

  it("lets the teacher retry refused parts, or leave them out after confirming", async () => {
    const user = userEvent.setup();
    const actions = renderReview({
      coverage: { expectedParts: 2, receivedParts: 1, captionedParts: 1, silentParts: 0, failedParts: 0, missingPositions: [1] },
      device: { sending: 0, refused: { count: 1, reason: "That recording is empty." } },
    });

    expect(screen.getByText("1 part wasn't accepted: That recording is empty. It's still saved on this device.")).toBeTruthy();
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
    const actions = renderReview({ coverage: threeCaptionedParts });

    await user.click(screen.getByRole("button", { name: "Discard" }));
    expect(actions.discard).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog", { name: "Discard this recording?" })).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Discard recording" }));

    expect(actions.discard).toHaveBeenCalledOnce();
    expect(await screen.findByRole("status")).toHaveProperty("textContent", "Recording discarded.");
  });

  it("keeps the lecture when the teacher changes their mind", async () => {
    const user = userEvent.setup();
    const actions = renderReview({ coverage: threeCaptionedParts });

    await user.click(screen.getByRole("button", { name: "Discard" }));
    await user.click(screen.getByRole("button", { name: "Keep it" }));

    expect(actions.discard).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("shows why sharing failed", () => {
    renderReview({
      coverage: threeCaptionedParts,
      error: "This recording has 1 part missing. Confirm the gaps to share it anyway.",
      actions: reviewActions({ share: async () => false }),
    });

    expect(screen.getByRole("alert").textContent).toBe("This recording has 1 part missing. Confirm the gaps to share it anyway.");
  });
});
