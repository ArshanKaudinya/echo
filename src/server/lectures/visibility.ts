import "server-only";
import { LECTURE_STATUSES, type LectureStatus, type Role } from "@/contracts/enums";

const VISIBLE_STATUSES: Record<Role, readonly LectureStatus[]> = {
  teacher: LECTURE_STATUSES,
  student: ["published"],
};

export function visibleLectureStatuses(role: Role): LectureStatus[] {
  return [...VISIBLE_STATUSES[role]];
}
