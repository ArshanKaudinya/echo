import type { TeacherClassDoubt } from "@/contracts/teacher";

const NEW_DOUBT_MS = 24 * 60 * 60 * 1000;

/** Not yet taken up first, then most votes; ties keep the order they came in. */
export function sortClassDoubts(doubts: TeacherClassDoubt[]): TeacherClassDoubt[] {
  return doubts.toSorted((a, b) => Number(a.cleared) - Number(b.cleared) || b.voteCount - a.voteCount);
}

export function isNewDoubt(doubt: TeacherClassDoubt, nowMs: number): boolean {
  return nowMs - Date.parse(doubt.createdAt) < NEW_DOUBT_MS;
}
