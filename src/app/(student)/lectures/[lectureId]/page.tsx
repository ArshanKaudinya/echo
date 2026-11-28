import { notFound } from "next/navigation";
import { Id } from "@/contracts/common";
import { requireSession } from "@/server/auth/session";
import { getStudentLectureView } from "@/server/student/student-lecture-view";
import { listStudentLectures } from "@/server/student/student-lectures";
import { findPreferences } from "@/server/users/preferences";
import { LectureScreen } from "./lecture-screen";

export default async function Page({ params, searchParams }: PageProps<"/lectures/[lectureId]">) {
  const [{ lectureId }, { line: lineParam, doubt: doubtParam }, user] = await Promise.all([
    params,
    searchParams,
    requireSession(),
  ]);
  if (!Id.safeParse(lectureId).success) notFound();

  const [view, lectures, preferences] = await Promise.all([
    getStudentLectureView(lectureId, user.userId),
    listStudentLectures(user.userId),
    findPreferences(user.userId),
  ]);
  if (!view) notFound();

  const focusedLine = view.lines.find((line) => line.id === lineParam);
  const initialDoubtId = view.myQuestions.find((question) => question.id === doubtParam)?.id ?? null;

  return (
    <LectureScreen
      key={lectureId}
      view={view}
      lectures={lectures}
      textSize={preferences.textSize}
      initialPositionMs={focusedLine?.startMs ?? view.lecture.positionMs ?? 0}
      initialFocusedLineId={initialDoubtId ? null : (focusedLine?.id ?? null)}
      initialDoubtId={initialDoubtId}
    />
  );
}
