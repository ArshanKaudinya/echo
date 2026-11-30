// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ApiCall } from "@/app/call-api";
import type { ClassDoubt, ClassDoubtResponse } from "@/contracts/student";
import { VoteButton } from "./vote-button";

const refresh = vi.fn();
const showToast = vi.fn();
const callApi = vi.fn<(url: string, init: RequestInit) => Promise<ApiCall<ClassDoubtResponse>>>();

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/components/ui/toast", () => ({ useToast: () => showToast }));
vi.mock("@/app/call-api", () => ({ callApi: (url: string, init: RequestInit) => callApi(url, init) }));

beforeEach(() => {
  refresh.mockReset();
  showToast.mockReset();
  callApi.mockReset();
});

afterEach(cleanup);

function classDoubt(overrides: Partial<ClassDoubt>): ClassDoubt {
  return {
    id: "9e8d7c6b-5a49-4382-a1b0-c9d8e7f6a5b4",
    text: "When do stomata close?",
    teacherReply: null,
    citedLine: null,
    voteCount: 8,
    votedByMe: false,
    postedByMe: false,
    cleared: false,
    createdAt: "2026-11-10T10:00:00.000Z",
    ...overrides,
  };
}

function deferredReply() {
  let resolve: (call: ApiCall<ClassDoubtResponse>) => void = () => {};
  callApi.mockReturnValue(new Promise((settle) => (resolve = settle)));
  return (doubt: ClassDoubt) => resolve({ ok: true, data: { doubt } });
}

describe("VoteButton", () => {
  it("turns the vote on at once, then saves it, toasts and refreshes", async () => {
    const user = userEvent.setup();
    const reply = deferredReply();
    render(<VoteButton doubt={classDoubt({ voteCount: 8, votedByMe: false })} variant="row" />);
    const button = screen.getByRole("button", { name: "Vote for this doubt" });
    expect(button.getAttribute("aria-pressed")).toBe("false");

    await user.click(button);

    expect(button.getAttribute("aria-pressed")).toBe("true");
    expect(button.textContent).toBe("▲9");
    expect(callApi).toHaveBeenCalledWith("/api/doubts/9e8d7c6b-5a49-4382-a1b0-c9d8e7f6a5b4/vote", { method: "PUT" });

    reply(classDoubt({ voteCount: 9, votedByMe: true }));
    await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
    expect(showToast).toHaveBeenCalledWith("Voted anonymously.");
  });

  it("turns the vote off with DELETE and no toast", async () => {
    const user = userEvent.setup();
    const reply = deferredReply();
    render(<VoteButton doubt={classDoubt({ voteCount: 14, votedByMe: true })} variant="sheet" />);
    const button = screen.getByRole("button", { name: "✓ You voted · 14" });

    await user.click(button);

    expect(button.getAttribute("aria-pressed")).toBe("false");
    expect(button.textContent).toBe("▲ Me too, take this up in class · 13");
    expect(callApi).toHaveBeenCalledWith(expect.any(String), { method: "DELETE" });

    reply(classDoubt({ voteCount: 13, votedByMe: false }));
    await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
    expect(showToast).not.toHaveBeenCalled();
  });

  it("goes back to the saved state and says so when the vote fails", async () => {
    const user = userEvent.setup();
    callApi.mockResolvedValue({ ok: false, failure: { status: null, code: null, message: "offline" } });
    render(<VoteButton doubt={classDoubt({ voteCount: 8, votedByMe: false })} variant="panel" />);

    await user.click(screen.getByRole("button", { name: "▲ Me too, take this up in class · 8" }));

    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith("Couldn’t save your vote. Check your connection and try again."),
    );
    expect(screen.getByRole("button", { name: "▲ Me too, take this up in class · 8" }).getAttribute("aria-pressed")).toBe(
      "false",
    );
    expect(refresh).not.toHaveBeenCalled();
  });
});
