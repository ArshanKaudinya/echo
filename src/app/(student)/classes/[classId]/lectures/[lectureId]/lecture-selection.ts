import type { ClassDoubt, MyQuestion } from "@/contracts/student";
import type { DoubtSubject } from "./doubt-subject";
import { threadOf } from "./doubt-thread";
import type { ActiveAsk } from "./use-ask-flow";

/** Which doubt the card shows: the one just asked, one of the student's own, or a classmate's. */
export type DoubtSelection = { kind: "ask" } | { kind: "mine"; id: string } | { kind: "classmate"; id: string };

/** Questions the student marked "Got it" or "Still unclear" on this visit, keyed by id, until the refreshed server copy catches up. */
export type RecordedOutcomes = Readonly<Record<string, MyQuestion>>;

/**
 * A recorded outcome moves a question on from "answered", or shares it with the class; until the server copy has caught
 * up with either, the recorded copy is newer.
 */
export function withOutcome(question: MyQuestion, outcomes: RecordedOutcomes): MyQuestion {
  const recorded = outcomes[question.id];
  if (!recorded) return question;
  const serverIsBehind = question.status === "answered" || (recorded.sharedWithClass && !question.sharedWithClass);
  return serverIsBehind ? recorded : question;
}

export function selectedSubject(
  selection: DoubtSelection | null,
  sources: { active: ActiveAsk | null; myQuestions: MyQuestion[]; classDoubts: ClassDoubt[]; outcomes: RecordedOutcomes },
): DoubtSubject | null {
  const { active, classDoubts, outcomes } = sources;
  const myQuestions = sources.myQuestions.map((question) => withOutcome(question, outcomes));
  if (!selection) return null;

  if (selection.kind === "classmate") {
    const doubt = classDoubts.find((candidate) => candidate.id === selection.id);
    return doubt ? { kind: "classmate", doubt } : null;
  }

  if (selection.kind === "mine") {
    const question = myQuestions.find((candidate) => candidate.id === selection.id);
    return question ? { kind: "mine", thread: threadOf(question, myQuestions) } : null;
  }

  if (!active) return null;
  switch (active.status) {
    case "loading":
      return { kind: "mine-loading", text: active.text, contextLine: active.contextLine };
    case "failed":
      return { kind: "mine-failed", text: active.text, contextLine: active.contextLine, message: active.message };
    case "answered": {
      const saved = myQuestions.find((candidate) => candidate.id === active.question.id);
      return { kind: "mine", thread: threadOf(saved ?? withOutcome(active.question, outcomes), myQuestions) };
    }
  }
}
