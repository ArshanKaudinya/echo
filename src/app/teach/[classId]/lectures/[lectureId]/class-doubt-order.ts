import type { TeacherClassDoubt } from "@/contracts/teacher";

const NEW_DOUBT_MS = 24 * 60 * 60 * 1000;

/** Neither replied to in Echo nor discussed in class. */
export function needsReply(doubt: Pick<TeacherClassDoubt, "cleared" | "teacherReply">): boolean {
  return !doubt.cleared && doubt.teacherReply === null;
}

/** Doubts that need a reply first, then most votes; ties keep the order they came in. */
export function sortClassDoubts(doubts: TeacherClassDoubt[]): TeacherClassDoubt[] {
  return doubts.toSorted((a, b) => Number(needsReply(b)) - Number(needsReply(a)) || b.voteCount - a.voteCount);
}

export function isNewDoubt(doubt: TeacherClassDoubt, nowMs: number): boolean {
  return nowMs - Date.parse(doubt.createdAt) < NEW_DOUBT_MS;
}
