// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ApiCall } from "@/app/call-api";
import { PracticeEditor } from "./practice-editor";
import { PracticeSummary } from "./practice-summary";

const refresh = vi.fn();
const callApi = vi.fn<(url: string, init: RequestInit) => Promise<ApiCall<unknown>>>();

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/app/call-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/app/call-api")>()),
  callApi: (url: string, init: RequestInit) => callApi(url, init),
}));

const LECTURE_ID = "5f0c9e1a-2b3d-4c5e-8f60-718293a4b5c6";

beforeEach(() => {
  refresh.mockReset();
  callApi.mockReset();
});

afterEach(cleanup);

describe("PracticeEditor", () => {
  it("creates a question with the answer students see after they try", async () => {
    const user = userEvent.setup();
    callApi.mockResolvedValueOnce({
      ok: true,
      data: { practice: { question: "Does pressure shift N2O4 ⇌ 2NO2?", answer: "Left: fewer moles." } },
    });
    render(<PracticeEditor lectureId={LECTURE_ID} practice={null} />);

    await user.click(screen.getByRole("button", { name: "Add a practice question" }));
    await user.type(screen.getByRole("textbox", { name: "Question" }), "Does pressure shift N2O4 ⇌ 2NO2?");
    await user.type(screen.getByRole("textbox", { name: "Answer students see after they try" }), "Left: fewer moles.");
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(callApi).toHaveBeenCalledWith(`/api/lectures/${LECTURE_ID}/practice`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question: "Does pressure shift N2O4 ⇌ 2NO2?", answer: "Left: fewer moles.", change: "wording" }),
    });
    await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
    expect(screen.queryByRole("textbox", { name: "Question" })).toBeNull();
  });

  it("says what is missing instead of saving an empty answer", async () => {
    const user = userEvent.setup();
    render(<PracticeEditor lectureId={LECTURE_ID} practice={null} />);

    await user.click(screen.getByRole("button", { name: "Add a practice question" }));
    await user.type(screen.getByRole("textbox", { name: "Question" }), "Does pressure shift it?");
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(screen.getByRole("alert").textContent).toBe("Write the answer students will see.");
    expect(callApi).not.toHaveBeenCalled();
  });

  it("shows the saved question with its counts and edits it from the saved text", async () => {
    const user = userEvent.setup();
    callApi.mockResolvedValueOnce({
      ok: true,
      data: { practice: { question: "Does adding pressure shift it?", answer: "Left." } },
    });
    render(
      <PracticeEditor lectureId={LECTURE_ID} practice={{ question: "Does pressure shift it?", answer: "Left." }}>
        <PracticeSummary
          summary={{
            practice: { question: "Does pressure shift it?", answer: "Left." },
            revision: 1,
            triedCount: 12,
            gotItCount: 8,
            partlyCount: 3,
            notYetCount: 1,
          }}
        />
      </PracticeEditor>,
    );

    expect(screen.getByText("Does pressure shift it?")).toBeTruthy();
    expect(screen.getByText("12 tried · 8 got it · 3 partly · 1 not yet")).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Edit" }));
    const question = screen.getByRole("textbox", { name: "Question" }) as HTMLInputElement;
    expect(question.value).toBe("Does pressure shift it?");
    expect((screen.getByRole("textbox", { name: "Answer students see after they try" }) as HTMLInputElement).value).toBe("Left.");
    await user.clear(question);
    await user.type(question, "Does adding pressure shift it?");
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(JSON.parse(String(callApi.mock.calls[0]![1].body))).toEqual({
      question: "Does adding pressure shift it?",
      answer: "Left.",
      change: "wording",
    });
    await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
  });

  it("deletes the question only after the teacher confirms", async () => {
    const user = userEvent.setup();
    callApi.mockResolvedValueOnce({ ok: true, data: null });
    render(<PracticeEditor lectureId={LECTURE_ID} practice={{ question: "Does pressure shift it?", answer: "Left." }} />);

    await user.click(screen.getByRole("button", { name: "Delete" }));

    expect(screen.getByText("Delete this question? Students' tries at it are deleted too.")).toBeTruthy();
    expect(callApi).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Keep it" }));
    await user.click(screen.getByRole("button", { name: "Delete" }));
    await user.click(screen.getByRole("button", { name: "Delete question" }));

    expect(callApi).toHaveBeenCalledWith(`/api/lectures/${LECTURE_ID}/practice`, { method: "DELETE" });
    await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
  });

  it("shows the server's message when saving fails", async () => {
    const user = userEvent.setup();
    callApi.mockResolvedValueOnce({
      ok: false,
      failure: { status: 404, code: "not_found", message: "That lecture doesn't exist." },
    });
    render(<PracticeEditor lectureId={LECTURE_ID} practice={{ question: "Does pressure shift it?", answer: "Left." }} />);

    await user.click(screen.getByRole("button", { name: "Edit" }));
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect((await screen.findByRole("alert")).textContent).toBe("That lecture doesn't exist.");
    expect(refresh).not.toHaveBeenCalled();
  });
});

describe("PracticeSummary", () => {
  it("says no one has tried yet when there are no tries", () => {
    render(
      <PracticeSummary
        summary={{
          practice: { question: "Does pressure shift it?", answer: "Left." },
          revision: 1,
          triedCount: 0,
          gotItCount: 0,
          partlyCount: 0,
          notYetCount: 0,
        }}
      />,
    );

    expect(screen.getByText("No one has tried it yet.")).toBeTruthy();
  });
});
