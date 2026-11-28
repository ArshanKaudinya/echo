// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ui/toast";
import { ReviewCard } from "./review-card";

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.removeAttribute("open");
  };
});

afterEach(cleanup);

describe("ReviewCard", () => {
  it("asks for confirmation in the app before discarding", async () => {
    const user = userEvent.setup();
    const onDiscard = vi.fn(async () => true);
    render(
      <ToastProvider>
        <ReviewCard
          classroomLabel="Class 7-B · Science"
          classroomName="Class 7-B"
          error={null}
          onShare={async () => true}
          onSaveDraft={() => {}}
          onDiscard={onDiscard}
        />
      </ToastProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Discard" }));
    expect(onDiscard).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog", { name: "Discard this recording?" })).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Discard recording" }));

    expect(onDiscard).toHaveBeenCalledOnce();
    expect(await screen.findByRole("status")).toHaveProperty("textContent", "Recording discarded.");
  });

  it("keeps the lecture when the teacher changes their mind", async () => {
    const user = userEvent.setup();
    const onDiscard = vi.fn(async () => true);
    render(
      <ToastProvider>
        <ReviewCard
          classroomLabel="Class 7-B · Science"
          classroomName="Class 7-B"
          error={null}
          onShare={async () => true}
          onSaveDraft={() => {}}
          onDiscard={onDiscard}
        />
      </ToastProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Discard" }));
    await user.click(screen.getByRole("button", { name: "Keep it" }));

    expect(onDiscard).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("toasts the class name once the lecture is shared", async () => {
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <ReviewCard
          classroomLabel="Class 7-B · Science"
          classroomName="Class 7-B"
          error={null}
          onShare={async () => true}
          onSaveDraft={() => {}}
          onDiscard={async () => true}
        />
      </ToastProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Share with Class 7-B" }));

    expect(await screen.findByRole("status")).toHaveProperty("textContent", "Shared with Class 7-B.");
  });

  it("shows why sharing failed", () => {
    render(
      <ToastProvider>
        <ReviewCard
          classroomLabel="Class 7-B · Science"
          classroomName="Class 7-B"
          error="The embeddings key isn't set, so this lecture stays a draft."
          onShare={async () => false}
          onSaveDraft={() => {}}
          onDiscard={async () => true}
        />
      </ToastProvider>,
    );

    expect(screen.getByRole("alert").textContent).toBe("The embeddings key isn't set, so this lecture stays a draft.");
  });
});
