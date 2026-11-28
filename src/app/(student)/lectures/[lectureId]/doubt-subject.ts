import type { LineRef } from "@/contracts/lines";
import type { ClassDoubt, MyQuestion } from "@/contracts/student";

/** What the doubt card shows: the student's own question while it is answered, after it failed or once saved, or a classmate's doubt. */
export type DoubtSubject =
  | { kind: "mine-loading"; text: string; contextLine: LineRef | null }
  | { kind: "mine-failed"; text: string; contextLine: LineRef | null; message: string }
  | { kind: "mine"; question: MyQuestion }
  | { kind: "classmate"; doubt: ClassDoubt };

/** Tells subjects apart, so a card's local state resets when it shows a different doubt. */
export function doubtSubjectKey(subject: DoubtSubject): string {
  if (subject.kind === "mine") return `mine:${subject.question.id}`;
  if (subject.kind === "classmate") return `classmate:${subject.doubt.id}`;
  return subject.kind;
}
