import type { MyQuestionListItem, MyQuestionStatus } from "@/contracts/student";

export type MyDoubtGroup = "inClass" | "answered" | "done";

const GROUP_ORDER: readonly MyDoubtGroup[] = ["inClass", "answered", "done"];

const groupOfStatus: Record<MyQuestionStatus, MyDoubtGroup> = {
  unclear: "inClass",
  answered: "answered",
  resolved: "done",
  cleared: "done",
};

export type GroupedDoubts = { group: MyDoubtGroup; questions: MyQuestionListItem[] };

/** Groups in display order, each keeping the input's order; empty groups are left out. */
export function groupMyDoubts(questions: readonly MyQuestionListItem[]): GroupedDoubts[] {
  return GROUP_ORDER.map((group) => ({
    group,
    questions: questions.filter((question) => groupOfStatus[question.status] === group),
  })).filter(({ questions: grouped }) => grouped.length > 0);
}
