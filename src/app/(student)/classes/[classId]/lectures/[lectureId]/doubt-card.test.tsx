// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ApiCall } from "@/app/call-api";
import type { TextSize } from "@/contracts/enums";
import type { ClassDoubt, MyQuestion, MyQuestionResponse } from "@/contracts/student";
import { DoubtCard, type DoubtCardVariant } from "./doubt-card";
import type { DoubtSubject } from "./doubt-subject";

const refresh = vi.fn();
const showToast = vi.fn();
const callApi = vi.fn<(url: string, init: RequestInit) => Promise<ApiCall<MyQuestionResponse>>>();

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/components/ui/toast", () => ({ useToast: () => showToast }));
vi.mock("@/app/call-api", async (importActual) => ({
  ...(await importActual<typeof import("@/app/call-api")>()),
  callApi: (url: string, init: RequestInit) => callApi(url, init),
}));

beforeEach(() => {
  refresh.mockClear();
  showToast.mockClear();
  callApi.mockReset();
});

afterEach(cleanup);

const chlorophyllLine = {
  id: "8b0f3a52-8f0e-4f2a-9a43-1f2c3d4e5f60",
  startMs: 760_000,
  text: "Chlorophyll traps sunlight.",
};

const stomataLine = {
  id: "5c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f",
  startMs: 95_000,
  text: "Stomata are tiny openings on the leaf.",
};

function question(overrides: Partial<MyQuestion>): MyQuestion {
  return {
    id: "0d6c1c1e-5b8f-4a55-9f0b-6a1f2b3c4d5e",
    lectureId: "4a2b1c3d-0000-4000-8000-000000000001",
    followUpOf: null,
    text: "Why do leaves need sunlight?",
    contextLine: chlorophyllLine,
    citedLine: chlorophyllLine,
    answer: "Sunlight joins water and carbon dioxide into food.",
    abstainReason: null,
    status: "answered",
    sharedWithClass: false,
    teacherReply: null,
    createdAt: "2026-11-10T10:00:00.000Z",
    ...overrides,
  };
}

function classDoubt(overrides: Partial<ClassDoubt>): ClassDoubt {
  return {
    id: "9e8d7c6b-5a49-4382-a1b0-c9d8e7f6a5b4",
    text: "When do stomata close?",
    teacherReply: null,
    citedLine: chlorophyllLine,
    voteCount: 8,
    votedByMe: false,
    postedByMe: false,
    cleared: false,
    createdAt: "2026-11-10T10:00:00.000Z",
    ...overrides,
  };
}

function mine(root: MyQuestion, followUps: MyQuestion[] = []): DoubtSubject {
  return { kind: "mine", thread: { root, followUps } };
}

function handlers() {
  return {
    onHear: vi.fn(),
    onClose: vi.fn(),
    onOutcome: vi.fn(),
    onAskSimpler: vi.fn(),
    onAskAgain: vi.fn(),
    onAskClass: vi.fn(),
    onRetry: vi.fn(),
  };
}

type Spies = ReturnType<typeof handlers>;

function cardProps(spies: Spies) {
  const { onClose, onAskClass, ...actions } = spies;
  return { onClose, onAskClass, actions };
}

function renderCard(subject: DoubtSubject, variant: DoubtCardVariant = "sheet", textSize: TextSize = "M") {
  const spies = handlers();
  render(
    <DoubtCard
      subject={subject}
      variant={variant}
      titleId="doubt-title"
      teacherName="Ms. Verma"
      textSize={textSize}
      {...cardProps(spies)}
    />,
  );
  return spies;
}

type VariantCase = {
  name: string;
  subject: DoubtSubject;
  label: string;
  askedHere: boolean;
  hear: boolean;
  present: string[];
  absent: string[];
};

const variantCases: VariantCase[] = [
  {
    name: "own question while it is answered",
    subject: { kind: "mine-loading", text: "Why do leaves need sunlight?", contextLine: chlorophyllLine },
    label: "You asked · 12:40",
    askedHere: true,
    hear: false,
    present: ["Looking through Ms. Verma’s lecture…"],
    absent: ["Got it", "Still unclear"],
  },
  {
    name: "own question that failed",
    subject: { kind: "mine-failed", text: "Why do leaves need sunlight?", contextLine: null, message: "Echo is busy." },
    label: "You asked",
    askedHere: false,
    hear: false,
    present: ["Echo is busy.", "Try again"],
    absent: ["Got it"],
  },
  {
    name: "own question, answered from the line it was asked on",
    subject: mine(question({ status: "answered" })),
    label: "You asked · 12:40",
    askedHere: false,
    hear: true,
    present: ["Sunlight joins water and carbon dioxide into food.", "Got it", "Still unclear"],
    absent: ["✓ You understood this", "Not found in the lecture’s lines"],
  },
  {
    name: "own question, understood",
    subject: mine(question({ status: "resolved" })),
    label: "You asked · 12:40",
    askedHere: false,
    hear: true,
    present: ["✓ You understood this"],
    absent: ["Got it"],
  },
  {
    name: "own question, still unclear and private",
    subject: mine(question({ status: "unclear", sharedWithClass: false })),
    label: "You asked · 12:40",
    askedHere: false,
    hear: true,
    present: ["Try a simpler explanation", "Ask my class without my name"],
    absent: ["Got it", "In class doubts, without your name"],
  },
  {
    name: "own question, still unclear and shared with the class",
    subject: mine(question({ status: "unclear", sharedWithClass: true })),
    label: "You asked · 12:40",
    askedHere: false,
    hear: true,
    present: ["In class doubts, without your name"],
    absent: ["Try a simpler explanation", "Ask my class without my name"],
  },
  {
    name: "own question, taken up in class",
    subject: mine(question({ status: "cleared", sharedWithClass: true })),
    label: "You asked · 12:40",
    askedHere: false,
    hear: true,
    present: ["✓ Taken up in class"],
    absent: ["Got it"],
  },
  {
    name: "classmate's doubt, not taken up",
    subject: { kind: "classmate", doubt: classDoubt({}) },
    label: "A classmate asked",
    askedHere: false,
    hear: true,
    present: ["▲ Me too, take this up in class · 8", "Votes are anonymous. The most-voted doubts get taken up in class."],
    absent: ["✓ Taken up in class"],
  },
  {
    name: "classmate's doubt with no cited line",
    subject: { kind: "classmate", doubt: classDoubt({ citedLine: null }) },
    label: "A classmate asked",
    askedHere: false,
    hear: false,
    present: ["▲ Me too, take this up in class · 8"],
    absent: [],
  },
  {
    name: "classmate's doubt, taken up",
    subject: { kind: "classmate", doubt: classDoubt({ cleared: true }) },
    label: "A classmate asked",
    askedHere: false,
    hear: true,
    present: ["✓ Taken up in class"],
    absent: ["▲ Me too, take this up in class · 8"],
  },
  {
    name: "own doubt among class doubts",
    subject: { kind: "classmate", doubt: classDoubt({ postedByMe: true, voteCount: 3 }) },
    label: "You asked",
    askedHere: false,
    hear: true,
    present: ["Your doubt · 3 classmates too", "Remove from class"],
    absent: ["▲ Me too, take this up in class · 3"],
  },
];

describe("DoubtCard", () => {
  it.each(variantCases)("renders the $name variant", ({ subject, label, askedHere, hear, present, absent }) => {
    renderCard(subject);

    expect(screen.getByText(label, { exact: true })).toBeTruthy();
    expect(screen.queryByText("You asked here") !== null).toBe(askedHere);
    expect(screen.queryByRole("button", { name: /Hear it from class/ }) !== null).toBe(hear);
    for (const text of present) expect(screen.getAllByText(text).length).toBeGreaterThan(0);
    for (const text of absent) expect(screen.queryByText(text)).toBeNull();
  });

  it("quotes the cited line, shows where the student asked, and hears the cited line", async () => {
    const user = userEvent.setup();
    const { onHear } = renderCard(mine(question({ contextLine: stomataLine, citedLine: chlorophyllLine })));

    expect(screen.getByRole("blockquote").textContent).toBe("Chlorophyll traps sunlight.");
    expect(screen.getByText("You asked here")).toBeTruthy();
    expect(screen.getByText("Stomata are tiny openings on the leaf.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Hear it from class 12:40 · Ms. Verma" }));

    expect(onHear).toHaveBeenCalledWith(chlorophyllLine);
  });

  it("shows an uncovered question as not found in the lecture's lines, offering a replay of its line and asking the class", async () => {
    const user = userEvent.setup();
    const notCovered = question({
      contextLine: stomataLine,
      citedLine: null,
      answer: "I couldn’t find this in the lecture’s lines.",
      abstainReason: "no_match",
    });
    const { onHear, onAskClass } = renderCard(mine(notCovered));

    expect(screen.getByText("Not found in the lecture’s lines")).toBeTruthy();
    expect(screen.getByText("I couldn’t find this in the lecture’s lines.")).toBeTruthy();
    expect(screen.queryByText("Echo’s explanation")).toBeNull();
    expect(screen.queryByRole("button", { name: /Hear it from class/ })).toBeNull();
    expect(screen.queryByRole("blockquote")).toBeNull();
    expect(screen.queryByRole("button", { name: "Got it" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Replay the line I asked about 1:35" }));
    await user.click(screen.getByRole("button", { name: "Ask my class without my name" }));

    expect(onHear).toHaveBeenCalledWith(stomataLine);
    expect(onAskClass).toHaveBeenCalledWith(notCovered);
  });

  it("offers no replay for an uncovered question asked without a line", () => {
    renderCard(mine(question({ contextLine: null, citedLine: null, abstainReason: "no_match" })));

    expect(screen.getByText("Not found in the lecture’s lines")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Replay the line I asked about/ })).toBeNull();
    expect(screen.getByRole("button", { name: "Ask my class without my name" })).toBeTruthy();
  });

  it("keeps still unclear private: it only saves the status, then offers a simpler explanation or asking the class", async () => {
    const user = userEvent.setup();
    const answered = question({ status: "answered" });
    callApi.mockResolvedValue({ ok: true, data: { question: { ...answered, status: "unclear" } } });
    const onAskSimpler = vi.fn();
    function CardThatRecordsOutcomes() {
      const [shown, setShown] = useState(answered);
      return (
        <DoubtCard
          subject={mine(shown)}
          variant="sheet"
          titleId="doubt-title"
          teacherName="Ms. Verma"
          textSize="M"
          actions={{ onHear: vi.fn(), onOutcome: setShown, onAskSimpler, onAskAgain: vi.fn(), onRetry: vi.fn() }}
          onClose={vi.fn()}
          onAskClass={vi.fn()}
        />
      );
    }
    render(<CardThatRecordsOutcomes />);

    await user.click(screen.getByRole("button", { name: "Still unclear" }));
    await user.click(await screen.findByRole("button", { name: "Try a simpler explanation" }));

    expect(callApi).toHaveBeenCalledOnce();
    expect(callApi).toHaveBeenCalledWith(`/api/questions/${answered.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ outcome: "still_unclear" }),
    });
    expect(screen.getByRole("button", { name: "Ask my class without my name" })).toBeTruthy();
    expect(showToast).not.toHaveBeenCalled();
    expect(onAskSimpler).toHaveBeenCalledWith({ root: { ...answered, status: "unclear" }, followUps: [] });
  });

  it("disables both outcome buttons while one is being saved", async () => {
    const user = userEvent.setup();
    callApi.mockReturnValue(new Promise(() => {}));
    renderCard(mine(question({ status: "answered" })));

    await user.click(screen.getByRole("button", { name: "Got it" }));

    expect(screen.getByRole("button", { name: "Got it" }).hasAttribute("disabled")).toBe(true);
    expect(screen.getByRole("button", { name: "Still unclear" }).hasAttribute("disabled")).toBe(true);
  });

  it("enlarges the answer and the quote at text size L", () => {
    renderCard(mine(question({})), "sheet", "L");

    expect(screen.getByText("Sunlight joins water and carbon dioxide into food.").className).toContain("text-19");
    expect(screen.getByText("Chlorophyll traps sunlight.").className).toContain("text-17");
  });

  it("sets the answer at the transcript's medium size at text size M", () => {
    renderCard(mine(question({})), "panel", "M");

    expect(screen.getByText("Sunlight joins water and carbon dioxide into food.").className).toContain("text-17");
  });

  it("names the question heading with the given id", () => {
    renderCard(mine(question({})));

    expect(screen.getByRole("heading", { name: "Why do leaves need sunlight?" }).id).toBe("doubt-title");
  });

  it("hears a classmate's cited line with its time and the teacher", async () => {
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
    const spies = handlers();
    const loading: DoubtSubject = { kind: "mine-loading", text: "Why do leaves need sunlight?", contextLine: null };
    const { rerender } = render(
      <DoubtCard subject={loading} variant="sheet" titleId="doubt-title" teacherName="Ms. Verma" textSize="M" {...cardProps(spies)} />,
    );
    const region = screen.getByText("Looking through Ms. Verma’s lecture…").closest("[aria-live]");
    expect(region?.getAttribute("aria-live")).toBe("polite");

    rerender(
      <DoubtCard
        subject={mine(question({}))}
        variant="sheet"
        titleId="doubt-title"
        teacherName="Ms. Verma"
        textSize="M"
        {...cardProps(spies)}
      />,
    );

    expect(region?.isConnected).toBe(true);
    expect(region?.textContent).toBe("Echo’s explanationSunlight joins water and carbon dioxide into food.");
  });

  it("has no close button of its own in the sheet, which brings one", () => {
    renderCard({ kind: "classmate", doubt: classDoubt({}) }, "sheet");

    expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
  });

  it("shows a classmate's doubt as its words, the lecture's line and the teacher's reply, with no explanation from Echo", () => {
    renderCard({
      kind: "classmate",
      doubt: classDoubt({ teacherReply: { text: "Stomata close at night to save water.", repliedAt: "2026-11-11T10:00:00.000Z" } }),
    });

    expect(screen.getByText("From your teacher")).toBeTruthy();
    expect(screen.getByText("Stomata close at night to save water.")).toBeTruthy();
    expect(screen.getByText("From the lecture")).toBeTruthy();
    expect(screen.queryByText("Echo’s explanation")).toBeNull();
  });

  it("labels Echo's explanation and the lecture's line on the student's own answer", () => {
    renderCard(mine(question({})));

    expect(screen.getByText("Echo’s explanation")).toBeTruthy();
    expect(screen.getByText("From the lecture")).toBeTruthy();
    expect(screen.queryByText("Your teacher replied")).toBeNull();
  });

  it("says when parts of the lecture have no captions, instead of that nothing matched", () => {
    renderCard(mine(question({ citedLine: null, abstainReason: "captions_incomplete" })));

    expect(screen.getByText("Some of this lecture has no captions yet")).toBeTruthy();
    expect(screen.queryByText("Not found in the lecture’s lines")).toBeNull();
  });

  it("shows the teacher's reply on the student's own question and offers to ask again about its line", async () => {
    const user = userEvent.setup();
    const replied = question({
      status: "unclear",
      sharedWithClass: true,
      teacherReply: { text: "Think of chlorophyll as a solar panel.", repliedAt: "2026-11-11T10:00:00.000Z" },
    });
    const { onAskAgain } = renderCard(mine(replied));

    expect(screen.getByText("Your teacher replied")).toBeTruthy();
    expect(screen.getByText("Think of chlorophyll as a solar panel.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Ask again" }));

    expect(onAskAgain).toHaveBeenCalledWith(replied);
  });

  it("threads a simpler explanation under its question and rates the newest answer", async () => {
    const user = userEvent.setup();
    callApi.mockReturnValue(new Promise(() => {}));
    const why = question({ status: "unclear" });
    const simpler = question({
      id: "7f6e5d4c-3b2a-4190-8f7e-6d5c4b3a2918",
      followUpOf: why.id,
      text: "Explain this more simply: Why do leaves need sunlight?",
      answer: "Leaves use sunlight like food for cooking.",
      status: "answered",
      createdAt: "2026-11-10T10:05:00.000Z",
    });
    renderCard(mine(why, [simpler]));

    expect(screen.getByRole("heading", { name: "Why do leaves need sunlight?" })).toBeTruthy();
    expect(screen.getByText("Simpler explanation")).toBeTruthy();
    expect(screen.getByText("Leaves use sunlight like food for cooking.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Got it" }));

    expect(callApi.mock.calls[0]![0]).toBe(`/api/questions/${simpler.id}`);
  });

  it("removes the student's own shared doubt from the class only after they confirm", async () => {
    const user = userEvent.setup();
    callApi.mockResolvedValue({ ok: true, data: null } as unknown as ApiCall<MyQuestionResponse>);
    const doubt = classDoubt({ postedByMe: true, voteCount: 3 });
    const { onClose } = renderCard({ kind: "classmate", doubt });

    await user.click(screen.getByRole("button", { name: "Remove from class" }));
    expect(callApi).not.toHaveBeenCalled();
    expect(screen.getByText("Take your doubt out of class doubts? Its votes go too, and it becomes private again.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Remove" }));

    expect(callApi).toHaveBeenCalledWith(`/api/doubts/${doubt.id}`, { method: "DELETE" });
    expect(onClose).toHaveBeenCalledOnce();
    expect(showToast).toHaveBeenCalledWith("Removed from class doubts.");
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("warns that removing a doubt the teacher replied to removes the reply too", async () => {
    const user = userEvent.setup();
    renderCard({
      kind: "classmate",
      doubt: classDoubt({
        postedByMe: true,
        teacherReply: { text: "Sunlight is the energy.", repliedAt: "2026-11-11T09:00:00.000Z" },
      }),
    });

    await user.click(screen.getByRole("button", { name: "Remove from class" }));

    expect(
      screen.getByText(
        "Take your doubt out of class doubts? Its votes go too, and it becomes private again. Your teacher’s reply goes with it.",
      ),
    ).toBeTruthy();
  });

  it("keeps the shared doubt when the student changes their mind", async () => {
    const user = userEvent.setup();
    renderCard({ kind: "classmate", doubt: classDoubt({ postedByMe: true }) });

    await user.click(screen.getByRole("button", { name: "Remove from class" }));
    await user.click(screen.getByRole("button", { name: "Keep it" }));

    expect(callApi).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Remove from class" })).toBeTruthy();
  });
});
