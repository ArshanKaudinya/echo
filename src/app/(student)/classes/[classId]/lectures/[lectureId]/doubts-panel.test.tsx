// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState, type ReactNode } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { ClassDoubt, MyQuestion } from "@/contracts/student";
import type { DoubtSubject } from "./doubt-subject";
import { DoubtsPanel, type DoubtsPanelTab } from "./doubts-panel";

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
  followUpOf: null,
  text: "Why do leaves need sunlight?",
  contextLine: null,
  citedLine: null,
  answer: "Sunlight joins water and carbon dioxide into food.",
  abstainReason: "no_match",
  status: "answered",
  sharedWithClass: false,
  teacherReply: null,
  createdAt: "2026-11-10T10:00:00.000Z",
};

const stomataQuestion: MyQuestion = {
  id: "1e7d2d2f-6c9a-4b66-8a1c-7b2a3c4d5e6f",
  lectureId: "4a2b1c3d-0000-4000-8000-000000000001",
  followUpOf: null,
  text: "Why are stomata so small?",
  contextLine: null,
  citedLine: null,
  answer: "So the leaf doesn't lose too much water.",
  abstainReason: "no_match",
  status: "cleared",
  sharedWithClass: false,
  teacherReply: null,
  createdAt: "2026-11-10T09:00:00.000Z",
};

const autotrophDoubt: ClassDoubt = {
  id: "9e8d7c6b-5a49-4382-a1b0-c9d8e7f6a5b4",
  text: "What is an autotroph?",
  teacherReply: null,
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
  followUpOf: null,
  text: "What does chlorophyll absorb?",
  contextLine: null,
  citedLine: null,
  answer: "This lecture doesn’t cover that.",
  abstainReason: "no_match",
  status: "unclear",
  sharedWithClass: false,
  teacherReply: null,
  createdAt: "2026-11-10T08:00:00.000Z",
};

const sharedUnclearQuestion: MyQuestion = {
  id: "3b9f4f4a-8e1c-4d88-8c3e-9d4c5e6f7082",
  lectureId: "4a2b1c3d-0000-4000-8000-000000000001",
  followUpOf: null,
  text: "Where is glucose stored?",
  contextLine: null,
  citedLine: null,
  answer: "This lecture doesn’t cover that.",
  abstainReason: "no_match",
  status: "unclear",
  sharedWithClass: true,
  teacherReply: null,
  createdAt: "2026-11-10T07:00:00.000Z",
};

function mine(root: MyQuestion): DoubtSubject {
  return { kind: "mine", thread: { root, followUps: [] } };
}

function renderPanel(
  subject: DoubtSubject | null,
  overrides: {
    classDoubts?: ClassDoubt[];
    myQuestions?: MyQuestion[];
    practice?: ReactNode;
    tab?: DoubtsPanelTab;
  } = {},
) {
  const handlers = {
    onSelectMine: vi.fn(),
    onSelectClassmate: vi.fn(),
    onClose: vi.fn(),
  };
  const actions = { onHear: vi.fn(), onOutcome: vi.fn(), onAskSimpler: vi.fn(), onAskAgain: vi.fn(), onRetry: vi.fn() };
  function Harness() {
    const [tab, setTab] = useState<DoubtsPanelTab>(overrides.tab ?? "ask");
    return (
      <DoubtsPanel
        tab={tab}
        onTabChange={setTab}
        teacherName="Ms. Verma"
        textSize="M"
        practice={overrides.practice ?? null}
        subject={subject}
        myQuestions={overrides.myQuestions ?? [sunlightQuestion, stomataQuestion]}
        classDoubts={overrides.classDoubts ?? [autotrophDoubt]}
        footer={<input aria-label="Ask a doubt" />}
        actions={actions}
        {...handlers}
      />
    );
  }
  render(<Harness />);
  return handlers;
}

describe("DoubtsPanel", () => {
  it("opens on Ask, with the hint, the ask box and counts on the other tabs", () => {
    renderPanel(null);

    expect(screen.getByRole("tab", { name: "Ask" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("tab", { name: "Mine here 2" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Class 1" })).toBeTruthy();
    expect(screen.queryByRole("tab", { name: "Practice" })).toBeNull();
    expect(screen.getByText("Tap any line in the lecture to ask about it, or type your doubt below.")).toBeTruthy();
    expect(screen.getByRole("textbox", { name: "Ask a doubt" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Why do leaves need sunlight/ })).toBeNull();
  });

  it("lists every question on Mine here, marking the one open on Ask, and hides the ask box there", async () => {
    const user = userEvent.setup();
    renderPanel(mine(sunlightQuestion));

    await user.click(screen.getByRole("tab", { name: "Mine here 2" }));

    const open = screen.getByRole("button", { name: "Why do leaves need sunlight? Answered" });
    expect(open.getAttribute("aria-current")).toBe("true");
    expect(screen.getByRole("button", { name: "Why are stomata so small? Taken up in class" })).toBeTruthy();
    expect(screen.queryByRole("textbox", { name: "Ask a doubt" })).toBeNull();
    expect(screen.getByRole("tabpanel", { name: "Mine here 2" })).toBeTruthy();
  });

  it("opens a question or a class doubt by its id", async () => {
    const user = userEvent.setup();
    const { onSelectMine, onSelectClassmate } = renderPanel(null);

    await user.click(screen.getByRole("tab", { name: "Mine here 2" }));
    await user.click(screen.getByRole("button", { name: /Why are stomata so small/ }));
    await user.click(screen.getByRole("tab", { name: "Class 1" }));
    await user.click(screen.getByRole("button", { name: "What is an autotroph? 4:10 · taken up in class" }));

    expect(onSelectMine).toHaveBeenCalledWith(stomataQuestion.id);
    expect(onSelectClassmate).toHaveBeenCalledWith(autotrophDoubt.id);
  });

  it("explains anonymous votes on Class and hides the vote button on the student's own doubt", () => {
    renderPanel(null, {
      tab: "class",
      classDoubts: [autotrophDoubt, { ...autotrophDoubt, id: "3a9f4f4b-8e1c-4d88-8c3e-9d4c5e6f7081", postedByMe: true }],
    });

    expect(screen.getAllByRole("button", { name: "Vote for this doubt" })).toHaveLength(1);
    expect(screen.getByText("Votes are anonymous. The most-voted doubts get taken up in class.")).toBeTruthy();
  });

  it("says so when there are no questions or class doubts yet", async () => {
    const user = userEvent.setup();
    renderPanel(null, { myQuestions: [], classDoubts: [] });

    await user.click(screen.getByRole("tab", { name: "Mine here" }));
    expect(screen.getByText("Doubts you ask about this lecture show up here.")).toBeTruthy();
    await user.click(screen.getByRole("tab", { name: "Class" }));
    expect(screen.getByText("No class doubts on this lecture yet.")).toBeTruthy();
  });

  it("tells a private still-unclear doubt from one shared with the class", () => {
    renderPanel(null, { tab: "mine", myQuestions: [privateUnclearQuestion, sharedUnclearQuestion] });

    expect(screen.getByRole("button", { name: "What does chlorophyll absorb? Still unclear" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Where is glucose stored? In class doubts" })).toBeTruthy();
  });

  it("lists a question once on Mine here, with its simpler explanations folded under it", async () => {
    const user = userEvent.setup();
    const simpler: MyQuestion = {
      ...sunlightQuestion,
      id: "4ca05b5b-9f2d-4e99-9d4f-0e5d6f708193",
      followUpOf: sunlightQuestion.id,
      text: "Explain this more simply: Why do leaves need sunlight?",
      status: "resolved",
      createdAt: "2026-11-10T10:05:00.000Z",
    };
    renderPanel(null, { myQuestions: [simpler, sunlightQuestion] });

    await user.click(screen.getByRole("tab", { name: "Mine here 1" }));

    expect(screen.getByRole("button", { name: "Why do leaves need sunlight? Understood" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Explain this more simply/ })).toBeNull();
  });

  it("gives the practice question its own tab when the lecture has one", async () => {
    const user = userEvent.setup();
    renderPanel(null, { practice: <p>Which way does the reaction shift?</p> });

    expect(screen.queryByText("Which way does the reaction shift?")).toBeNull();
    await user.click(screen.getByRole("tab", { name: "Practice" }));

    expect(screen.getByText("Which way does the reaction shift?")).toBeTruthy();
  });

  it("falls back to Ask when asked for a Practice tab the lecture doesn't have", () => {
    renderPanel(null, { tab: "practice" });

    expect(screen.getByRole("tab", { name: "Ask" }).getAttribute("aria-selected")).toBe("true");
  });

  it("opens the share sheet for the doubt in the card, prefilled with its words", async () => {
    const user = userEvent.setup();
    renderPanel(mine(privateUnclearQuestion), { myQuestions: [privateUnclearQuestion] });

    await user.click(screen.getByRole("button", { name: "Ask my class without my name" }));

    expect(screen.getByRole("dialog", { name: "Ask your class without your name" })).toBeTruthy();
    const field = screen.getByRole("textbox", { name: "Your doubt, as your class will read it" });
    expect((field as HTMLInputElement).value).toBe("What does chlorophyll absorb?");
  });
});
