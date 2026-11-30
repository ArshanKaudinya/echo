export const LECTURE_VIEWS = ["doubts", "practice", "moments", "transcript"] as const;
export type LectureView = (typeof LECTURE_VIEWS)[number];

/** Needs a reply is the default, so a missing or unknown view lands there. */
export function parseLectureView(param: string | string[] | undefined): LectureView {
  return LECTURE_VIEWS.find((view) => view === param) ?? "doubts";
}

/** The default view keeps the URL bare. */
export function lectureViewHref(lecturePath: string, view: LectureView): string {
  return view === "doubts" ? lecturePath : `${lecturePath}?view=${view}`;
}
