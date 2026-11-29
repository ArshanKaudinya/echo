// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ClassDoubt, MyQuestion } from "@/contracts/student";
import { DoubtCard, type DoubtCardVariant } from "./doubt-card";
import type { DoubtSubject } from "./doubt-subject";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/components/ui/toast", () => ({ useToast: () => vi.fn() }));

afterEach(cleanup);

const chlorophyllLine = {
  id: "8b0f3a52-8f0e-4f2a-9a43-1f2c3d4e5f60",
  startMs: 760_000,
  text: "Chlorophyll traps sunlight.",
};

function question(overrides: Partial<MyQuestion>): MyQuestion {
  return {
    id: "0d6c1c1e-5b8f-4a55-9f0b-6a1f2b3c4d5e",
    lectureId: "4a2b1c3d-0000-4000-8000-000000000001",
    text: "Why do leaves need sunlight?",
    contextLine: chlorophyllLine,
    citedLine: chlorophyllLine,
    answer: "Sunlight joins water and carbon dioxide into food.",
    status: "answered",
    sharedWithClass: false,
    createdAt: "2026-11-10T10:00:00.000Z",
    ...overrides,
  };
}

function classDoubt(overrides: Partial<ClassDoubt>): ClassDoubt {
  return {
    id: "9e8d7c6b-5a49-4382-a1b0-c9d8e7f6a5b4",
    text: "When do stomata close?",
    answer: "At night, to save water.",
    citedLine: chlorophyllLine,
    voteCount: 8,
    votedByMe: false,
    postedByMe: false,
    cleared: false,
    createdAt: "2026-11-10T10:00:00.000Z",
    ...overrides,
  };
}

function renderCard(subject: DoubtSubject, variant: DoubtCardVariant = "sheet") {
  const handlers = { onHear: vi.fn(), onClose: vi.fn(), onOutcome: vi.fn(), onRetry: vi.fn() };
  render(<DoubtCard subject={subject} variant={variant} titleId="doubt-title" teacherName="Ms. Verma" {...handlers} />);
  return handlers;
}

type VariantCase = {
  name: string;
  subject: DoubtSubject;
  label: string;
  context: boolean;
  hear: boolean;
  present: string[];
  absent: string[];
};

const variantCases: VariantCase[] = [
  {
    name: "own question while it is answered",
    subject: { kind: "mine-loading", text: "Why do leaves need sunlight?", contextLine: chlorophyllLine },
    label: "You asked · 12:40",
    context: true,
    hear: false,
    present: ["Looking through Ms. Verma’s lecture…"],
    absent: ["Got it", "Still unclear"],
  },
  {
    name: "own question that failed",
    subject: { kind: "mine-failed", text: "Why do leaves need sunlight?", contextLine: null, message: "Echo is busy." },
    label: "You asked",
    context: false,
    hear: false,
    present: ["Echo is busy.", "Try again"],
    absent: ["Got it"],
  },
  {
    name: "own question, answered",
    subject: { kind: "mine", question: question({ status: "answered" }) },
    label: "You asked · 12:40",
    context: true,
    hear: true,
    present: ["Sunlight joins water and carbon dioxide into food.", "Got it", "Still unclear"],
    absent: ["✓ You understood this"],
  },
  {
    name: "own question, understood",
    subject: { kind: "mine", question: question({ status: "resolved" }) },
    label: "You asked · 12:40",
    context: true,
    hear: true,
    present: ["✓ You understood this"],
    absent: ["Got it"],
  },
  {
    name: "own question, still unclear",
    subject: { kind: "mine", question: question({ status: "unclear", contextLine: null, citedLine: null }) },
    label: "You asked",
    context: false,
    hear: false,
    present: ["In class doubts, without your name"],
    absent: ["Got it"],
  },
  {
    name: "own question, taken up in class",
    subject: { kind: "mine", question: question({ status: "cleared" }) },
    label: "You asked · 12:40",
    context: true,
    hear: true,
    present: ["✓ Taken up in class"],
    absent: ["Got it"],
  },
  {
    name: "classmate's doubt, not taken up",
    subject: { kind: "classmate", doubt: classDoubt({}) },
    label: "A classmate asked",
    context: false,
    hear: true,
    present: ["▲ Me too, take this up in class · 8", "Votes are anonymous. The most-voted doubts get taken up in class."],
    absent: ["✓ Taken up in class"],
  },
  {
    name: "classmate's doubt with no cited line",
    subject: { kind: "classmate", doubt: classDoubt({ citedLine: null }) },
    label: "A classmate asked",
    context: false,
    hear: false,
    present: ["▲ Me too, take this up in class · 8"],
    absent: [],
  },
  {
    name: "classmate's doubt, taken up",
    subject: { kind: "classmate", doubt: classDoubt({ cleared: true }) },
    label: "A classmate asked",
    context: false,
    hear: true,
    present: ["✓ Taken up in class"],
    absent: ["▲ Me too, take this up in class · 8"],
  },
  {
    name: "own doubt among class doubts",
    subject: { kind: "classmate", doubt: classDoubt({ postedByMe: true, voteCount: 3 }) },
    label: "You asked",
    context: false,
    hear: true,
    present: ["Your doubt · 3 classmates too"],
    absent: ["▲ Me too, take this up in class · 3"],
  },
];

describe("DoubtCard", () => {
  it.each(variantCases)("renders the $name variant", ({ subject, label, context, hear, present, absent }) => {
    renderCard(subject);

    expect(screen.getByText(label, { exact: true })).toBeTruthy();
    expect(screen.queryByText(chlorophyllLine.text) !== null).toBe(context);
    expect(screen.queryByRole("button", { name: /Hear it from class/ }) !== null).toBe(hear);
    for (const text of present) expect(screen.getAllByText(text).length).toBeGreaterThan(0);
    for (const text of absent) expect(screen.queryByText(text)).toBeNull();
  });

  it("names the question heading with the given id", () => {
    renderCard({ kind: "mine", question: question({}) });

    expect(screen.getByRole("heading", { name: "Why do leaves need sunlight?" }).id).toBe("doubt-title");
  });

  it("hears the cited line with its time and the teacher", async () => {
    const user = userEvent.setup();
    const { onHear } = renderCard({ kind: "classmate", doubt: classDoubt({}) });

    await user.click(screen.getByRole("button", { name: "Hear it from class 12:40 · Ms. Verma" }));

    expect(onHear).toHaveBeenCalledWith(chlorophyllLine);
  });

  it("shows a close button only in the panel", async () => {
    const user = userEvent.setup();
    const { onClose } = renderCard({ kind: "classmate", doubt: classDoubt({}) }, "panel");

    await user.click(screen.getByRole("button", { name: "Close" }));

    expect(onClose).toHaveBeenCalledOnce();
  });

  it("asks a failed question again and keeps focus on the card", async () => {
    const user = userEvent.setup();
    const { onRetry } = renderCard({ kind: "mine-failed", text: "Why green?", contextLine: null, message: "Echo is busy." });

    await user.click(screen.getByRole("button", { name: "Try again" }));

    expect(onRetry).toHaveBeenCalledOnce();
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Why green?" }));
  });

  it("puts the answer in a live region that is already there while the answer is looked up", () => {
    const handlers = { onHear: vi.fn(), onClose: vi.fn(), onOutcome: vi.fn(), onRetry: vi.fn() };
    const loading: DoubtSubject = { kind: "mine-loading", text: "Why do leaves need sunlight?", contextLine: null };
    const { rerender } = render(
      <DoubtCard subject={loading} variant="sheet" titleId="doubt-title" teacherName="Ms. Verma" {...handlers} />,
    );
    const region = screen.getByText("Looking through Ms. Verma’s lecture…").closest("[aria-live]");
    expect(region?.getAttribute("aria-live")).toBe("polite");

    rerender(
      <DoubtCard
        subject={{ kind: "mine", question: question({}) }}
        variant="sheet"
        titleId="doubt-title"
        teacherName="Ms. Verma"
        {...handlers}
      />,
    );

    expect(region?.isConnected).toBe(true);
    expect(region?.textContent).toBe("Sunlight joins water and carbon dioxide into food.");
  });

  it("has no close button of its own in the sheet, which brings one", () => {
    renderCard({ kind: "classmate", doubt: classDoubt({}) }, "sheet");

    expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
  });
});
