// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { ClassDoubt, MyQuestion } from "@/contracts/student";
import type { DoubtSubject } from "./doubt-subject";
import { DoubtsPanel } from "./doubts-panel";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/components/ui/toast", () => ({ useToast: () => vi.fn() }));

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.removeAttribute("open");
  };
});

afterEach(cleanup);

const sunlightQuestion: MyQuestion = {
  id: "0d6c1c1e-5b8f-4a55-9f0b-6a1f2b3c4d5e",
  lectureId: "4a2b1c3d-0000-4000-8000-000000000001",
  text: "Why do leaves need sunlight?",
  contextLine: null,
  citedLine: null,
  answer: "Sunlight joins water and carbon dioxide into food.",
  status: "answered",
  sharedWithClass: false,
  createdAt: "2026-11-10T10:00:00.000Z",
};

const stomataQuestion: MyQuestion = {
  id: "1e7d2d2f-6c9a-4b66-8a1c-7b2a3c4d5e6f",
  lectureId: "4a2b1c3d-0000-4000-8000-000000000001",
  text: "Why are stomata so small?",
  contextLine: null,
  citedLine: null,
  answer: "So the leaf doesn't lose too much water.",
  status: "cleared",
  sharedWithClass: false,
  createdAt: "2026-11-10T09:00:00.000Z",
};

const autotrophDoubt: ClassDoubt = {
  id: "9e8d7c6b-5a49-4382-a1b0-c9d8e7f6a5b4",
  text: "What is an autotroph?",
  answer: null,
  citedLine: { id: "2f8e3e3a-7d0b-4c77-9b2d-8c3b4d5e6f70", startMs: 250_000, text: "Plants make their own food." },
  voteCount: 6,
  votedByMe: false,
  postedByMe: false,
  cleared: true,
  createdAt: "2026-11-10T10:00:00.000Z",
};

const privateUnclearQuestion: MyQuestion = {
  id: "2a8e3e3f-7d0b-4c77-9b2d-8c3b4d5e6f71",
  lectureId: "4a2b1c3d-0000-4000-8000-000000000001",
  text: "What does chlorophyll absorb?",
  contextLine: null,
  citedLine: null,
  answer: "This lecture doesn’t cover that.",
  status: "unclear",
  sharedWithClass: false,
  createdAt: "2026-11-10T08:00:00.000Z",
};

const sharedUnclearQuestion: MyQuestion = {
  id: "3b9f4f4a-8e1c-4d88-8c3e-9d4c5e6f7082",
  lectureId: "4a2b1c3d-0000-4000-8000-000000000001",
  text: "Where is glucose stored?",
  contextLine: null,
  citedLine: null,
  answer: "This lecture doesn’t cover that.",
  status: "unclear",
  sharedWithClass: true,
  createdAt: "2026-11-10T07:00:00.000Z",
};

function renderPanel(
  subject: DoubtSubject | null,
  overrides: { classDoubts?: ClassDoubt[]; myQuestions?: MyQuestion[] } = {},
) {
  const handlers = {
    onSelectMine: vi.fn(),
    onSelectClassmate: vi.fn(),
    onClose: vi.fn(),
    onHear: vi.fn(),
    onOutcome: vi.fn(),
    onAskSimpler: vi.fn(),
    onRetry: vi.fn(),
  };
  render(
    <DoubtsPanel
      teacherName="Ms. Verma"
      textSize="M"
      practice={null}
      subject={subject}
      myQuestions={overrides.myQuestions ?? [sunlightQuestion, stomataQuestion]}
      classDoubts={overrides.classDoubts ?? [autotrophDoubt]}
      footer={<input aria-label="Ask a doubt" />}
      {...handlers}
    />,
  );
  return handlers;
}

function yourDoubts() {
  const section = screen.getByRole("heading", { name: "Your doubts here" }).closest("section");
  if (!section) throw new Error("no Your doubts section");
  return within(section);
}

describe("DoubtsPanel", () => {
  it("shows the empty hint when no doubt is open, and every question below it", () => {
    renderPanel(null);

    expect(screen.getByText("Tap any line in the lecture to ask about it, or type your doubt below.")).toBeTruthy();
    expect(yourDoubts().getByRole("button", { name: "Why do leaves need sunlight? Answered" })).toBeTruthy();
    expect(yourDoubts().getByRole("button", { name: "Why are stomata so small? Taken up in class" })).toBeTruthy();
  });

  it("leaves the question shown in the card out of Your doubts", () => {
    renderPanel({ kind: "mine", question: sunlightQuestion });

    expect(screen.getByRole("heading", { name: "Why do leaves need sunlight?" })).toBeTruthy();
    expect(yourDoubts().queryByRole("button", { name: /Why do leaves need sunlight/ })).toBeNull();
    expect(yourDoubts().getByRole("button", { name: /Why are stomata so small/ })).toBeTruthy();
    expect(screen.queryByText("Tap any line in the lecture to ask about it, or type your doubt below.")).toBeNull();
  });

  it("opens a question or a class doubt by its id", async () => {
    const user = userEvent.setup();
    const { onSelectMine, onSelectClassmate } = renderPanel(null);

    await user.click(yourDoubts().getByRole("button", { name: /Why are stomata so small/ }));
    await user.click(screen.getByRole("button", { name: "What is an autotroph? 4:10 · taken up in class" }));

    expect(onSelectMine).toHaveBeenCalledWith(stomataQuestion.id);
    expect(onSelectClassmate).toHaveBeenCalledWith(autotrophDoubt.id);
  });

  it("hides the vote button on the student's own class doubt", () => {
    renderPanel(null, { classDoubts: [autotrophDoubt, { ...autotrophDoubt, id: "3a9f4f4b-8e1c-4d88-8c3e-9d4c5e6f7081", postedByMe: true }] });

    expect(screen.getAllByRole("button", { name: "Vote for this doubt" })).toHaveLength(1);
  });

  it("tells a private still-unclear doubt from one shared with the class", () => {
    renderPanel(null, { myQuestions: [privateUnclearQuestion, sharedUnclearQuestion] });

    expect(yourDoubts().getByRole("button", { name: "What does chlorophyll absorb? Still unclear" })).toBeTruthy();
    expect(yourDoubts().getByRole("button", { name: "Where is glucose stored? In class doubts" })).toBeTruthy();
  });

  it("opens the share sheet for the doubt in the card, prefilled with its words", async () => {
    const user = userEvent.setup();
    renderPanel({ kind: "mine", question: privateUnclearQuestion }, { myQuestions: [privateUnclearQuestion] });

    await user.click(screen.getByRole("button", { name: "Ask my class without my name" }));

    expect(screen.getByRole("dialog", { name: "Ask your class without your name" })).toBeTruthy();
    const field = screen.getByRole("textbox", { name: "Your doubt, as your class will read it" });
    expect((field as HTMLInputElement).value).toBe("What does chlorophyll absorb?");
  });

  it("renders the footer it is given", () => {
    renderPanel(null);

    expect(screen.getByRole("textbox", { name: "Ask a doubt" })).toBeTruthy();
  });
});
