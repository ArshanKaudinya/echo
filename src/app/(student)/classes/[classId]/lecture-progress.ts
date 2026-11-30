import { DONE_FRACTION } from "@/contracts/enums";
import type { StudentLectureSummary } from "@/contracts/student";

/** "opened" means the student has opened the lecture but not played any of it. */
export type LectureProgress = "new" | "opened" | "partlyPlayed" | "done";

type ProgressFields = Pick<StudentLectureSummary, "positionMs" | "listenedMs" | "durationMs">;

/** Judged by what the student actually heard; where the playhead sits says nothing, because a seek moves it. */
export function lectureProgress({ positionMs, listenedMs, durationMs }: ProgressFields): LectureProgress {
  if (positionMs === null) return "new";
  if (listenedMs >= durationMs * DONE_FRACTION) return "done";
  if (listenedMs > 0) return "partlyPlayed";
  return "opened";
}

/** The newest partly played lecture, else the newest unfinished one; never a finished one. Expects lectures newest first. */
export function continueCandidate(lectures: readonly StudentLectureSummary[]): StudentLectureSummary | null {
  return (
    lectures.find((lecture) => lectureProgress(lecture) === "partlyPlayed") ??
    lectures.find((lecture) => lectureProgress(lecture) !== "done") ??
    null
  );
}

export type ContinueAction = "start" | "resume";

export function continueAction(lecture: ProgressFields): ContinueAction {
  return lectureProgress(lecture) === "partlyPlayed" ? "resume" : "start";
}
