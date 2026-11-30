import type { LineRef } from "@/contracts/lines";
import type { ClassDoubt, MyQuestion } from "@/contracts/student";
import type { DoubtThread } from "./doubt-thread";

/** What the doubt card shows: the student's own question while it is answered, after it failed, or once saved with its simpler explanations, or a classmate's doubt. */
export type DoubtSubject =
  | { kind: "mine-loading"; text: string; contextLine: LineRef | null }
  | { kind: "mine-failed"; text: string; contextLine: LineRef | null; message: string }
  | { kind: "mine"; thread: DoubtThread }
  | { kind: "classmate"; doubt: ClassDoubt };

/** What the lecture screen does for the doubt card, wherever the card is shown. */
export type DoubtActions = {
  /** Plays the line, from a little before it to its end. */
  onHear: (line: LineRef) => void;
  onOutcome: (question: MyQuestion) => void;
  /** Asks for a simpler explanation of the thread's newest answer, as its follow-up. */
  onAskSimpler: (thread: DoubtThread) => void;
  /** Takes the student to the ask box, about the question's line. */
  onAskAgain: (question: MyQuestion) => void;
  onRetry: () => void;
};
