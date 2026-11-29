import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Id } from "@/contracts/common";
import { requireSession } from "@/server/auth/session";
import { getStudentLectureView } from "@/server/student/student-lecture-view";
import { findStudentLecture, listClassLectures } from "@/server/student/student-lectures";
import { findPreferences } from "@/server/users/preferences";
import { LectureScreen } from "./lecture-screen";

type LecturePageParams = PageProps<"/classes/[classId]/lectures/[lectureId]">["params"];

/** Null unless the lecture is in this class and the student can see it. */
async function findClassLecture(params: LecturePageParams) {
  const [{ classId, lectureId }, user] = await Promise.all([params, requireSession()]);
  if (!Id.safeParse(classId).success || !Id.safeParse(lectureId).success) return null;
  const lecture = await findStudentLecture(lectureId, user.userId);
  return lecture?.classId === classId ? { user, lecture } : null;
}

export async function generateMetadata({ params }: PageProps<"/classes/[classId]/lectures/[lectureId]">): Promise<Metadata> {
  const found = await findClassLecture(params);
  return found ? { title: found.lecture.title } : {};
}

export default async function Page({ params, searchParams }: PageProps<"/classes/[classId]/lectures/[lectureId]">) {
  const [found, { line: lineParam, doubt: doubtParam }] = await Promise.all([findClassLecture(params), searchParams]);
  if (!found) notFound();
  const { user, lecture } = found;

  const [view, lectures, preferences] = await Promise.all([
    getStudentLectureView(lecture.id, user.userId),
    listClassLectures(user.userId, lecture.classId),
    findPreferences(user.userId),
  ]);
  if (!view) notFound();

  const focusedLine = view.lines.find((line) => line.id === lineParam);
  const initialDoubtId = view.myQuestions.find((question) => question.id === doubtParam)?.id ?? null;

  return (
    <LectureScreen
      key={lecture.id}
      view={view}
      lectures={lectures}
      textSize={preferences.textSize}
      answerLanguage={preferences.answerLanguage}
      initialPositionMs={focusedLine?.startMs ?? view.lecture.positionMs ?? 0}
      initialFocusedLineId={initialDoubtId ? null : (focusedLine?.id ?? null)}
      initialDoubtId={initialDoubtId}
    />
  );
}
