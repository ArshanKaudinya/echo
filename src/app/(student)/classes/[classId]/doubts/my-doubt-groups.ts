import type { MyQuestionListItem } from "@/contracts/student";
import { questionStanding, type QuestionStanding } from "./question-standing";

export type MyDoubtGroup = "inClass" | "stillUnclear" | "answered" | "done";

const GROUP_ORDER: readonly MyDoubtGroup[] = ["inClass", "stillUnclear", "answered", "done"];

const groupOfStanding: Record<QuestionStanding, MyDoubtGroup> = {
  inClassDoubts: "inClass",
  stillUnclear: "stillUnclear",
  answered: "answered",
  understood: "done",
  takenUp: "done",
};

export type GroupedDoubts = { group: MyDoubtGroup; questions: MyQuestionListItem[] };

/** A teacher's reply is still to be read, so a replied doubt stays in class even after it was taken up. */
function groupOf(question: MyQuestionListItem): MyDoubtGroup {
  return question.teacherReply ? "inClass" : groupOfStanding[questionStanding(question)];
}

/** Groups in display order, each keeping the input's order; empty groups are left out. */
export function groupMyDoubts(questions: readonly MyQuestionListItem[]): GroupedDoubts[] {
  return GROUP_ORDER.map((group) => ({
    group,
    questions: questions.filter((question) => groupOf(question) === group),
  })).filter(({ questions: grouped }) => grouped.length > 0);
}
