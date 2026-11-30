import type { MyQuestion } from "@/contracts/student";
import { questionStanding, type QuestionStanding } from "../../doubts/question-standing";

/** A question the student asked, and the simpler explanations they asked for after it, oldest first. */
export type DoubtThread = { root: MyQuestion; followUps: MyQuestion[] };

/** The question a thread starts from; a follow-up whose parent isn't in the list starts its own thread. */
function rootIdOf(question: MyQuestion, byId: ReadonlyMap<string, MyQuestion>): string {
  const seen = new Set<string>();
  let current = question;
  while (current.followUpOf && !seen.has(current.id)) {
    seen.add(current.id);
    const parent = byId.get(current.followUpOf);
    if (!parent) break;
    current = parent;
  }
  return current.id;
}

export function threadOf(question: MyQuestion, questions: readonly MyQuestion[]): DoubtThread {
  const byId = new Map(questions.map((candidate) => [candidate.id, candidate]));
  byId.set(question.id, question);
  const rootId = rootIdOf(question, byId);
  const members = [...byId.values()].filter((candidate) => rootIdOf(candidate, byId) === rootId);
  const followUps = members
    .filter((member) => member.id !== rootId)
    .sort((first, second) => first.createdAt.localeCompare(second.createdAt));
  return { root: byId.get(rootId)!, followUps };
}

/** Each thread once, by its first question, in the list's order. */
export function threadRoots(questions: readonly MyQuestion[]): MyQuestion[] {
  const byId = new Map(questions.map((question) => [question.id, question]));
  return questions.filter((question) => rootIdOf(question, byId) === question.id);
}

/** The newest answer in the thread, the one the student rates or asks about next. */
export function latestOf({ root, followUps }: DoubtThread): MyQuestion {
  return followUps.at(-1) ?? root;
}

/** Sharing and the class taking it up belong to the first question; otherwise the newest answer says where it stands. */
export function threadStanding(thread: DoubtThread): QuestionStanding {
  const rootStanding = questionStanding(thread.root);
  if (rootStanding === "inClassDoubts" || rootStanding === "takenUp") return rootStanding;
  return questionStanding(latestOf(thread));
}
