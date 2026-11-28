import { DONE_FRACTION } from "@/contracts/enums";
import type { StudentLectureSummary } from "@/contracts/student";

/** "opened" means the student has opened the lecture but not played any of it. */
export type LectureProgress = "new" | "opened" | "partlyPlayed" | "done";

type ProgressFields = Pick<StudentLectureSummary, "positionMs" | "durationMs">;

export function lectureProgress({ positionMs, durationMs }: ProgressFields): LectureProgress {
  if (positionMs === null) return "new";
  if (positionMs >= durationMs * DONE_FRACTION) return "done";
  if (positionMs > 0) return "partlyPlayed";
  return "opened";
}

/** The newest partly played lecture, else the newest lecture. Expects lectures newest first. */
export function continueCandidate(lectures: readonly StudentLectureSummary[]): StudentLectureSummary | null {
  return lectures.find((lecture) => lectureProgress(lecture) === "partlyPlayed") ?? lectures[0] ?? null;
}
