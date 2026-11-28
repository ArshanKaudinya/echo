export type LectureView = "overview" | "transcript";

export function parseLectureView(param: string | string[] | undefined): LectureView {
  return param === "transcript" ? "transcript" : "overview";
}

/** Overview is the default, so its URL stays bare. */
export function lectureViewHref(lecturePath: string, view: LectureView): string {
  return view === "overview" ? lecturePath : `${lecturePath}?view=${view}`;
}
