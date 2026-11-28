import { notFound, redirect } from "next/navigation";
import { formatDayMonth } from "@/app/_shared/format";
import { Id } from "@/contracts/common";
import type { LectureOverview } from "@/contracts/teacher";
import { getMessages, type Messages } from "@/i18n/messages";
import { viewerLanguage } from "@/i18n/viewer-language";
import { requireSession } from "@/server/auth/session";
import { findAccessibleClass } from "@/server/classes/access";
import { getLectureOverview } from "@/server/teacher/lecture-overview";
import { listTeacherLectures } from "@/server/teacher/teacher-lectures";
import { ClassCodeCard } from "../../class-code-card";
import { ClassPicker } from "../../class-picker";
import { LectureListColumn } from "../../lecture-list-column";
import { LecturePicker } from "../../lecture-picker";
import { parseLectureView } from "./lecture-view";
import { LectureViewTabs } from "./lecture-view-tabs";
import { OverviewTab } from "./overview-tab";
import { TeacherTranscript } from "./teacher-transcript";
import { UnsharedLectureBanner } from "./unshared-lecture-banner";

function headerMeta({ lecture, listenedCount, memberCount }: LectureOverview, t: Messages["teacher"]): string {
  const minutes = Math.round(lecture.durationMs / 60_000);
  switch (lecture.status) {
    case "published":
      return t.publishedMeta(formatDayMonth(lecture.startedAt), minutes, listenedCount, memberCount);
    case "draft":
      return t.draftMeta(minutes);
    case "recording":
      return t.recordingMeta(minutes);
  }
}

export default async function Page({ params, searchParams }: PageProps<"/teach/[classId]/lectures/[lectureId]">) {
  const [{ classId, lectureId }, { view: viewParam, line: lineParam }, user] = await Promise.all([
    params,
    searchParams,
    requireSession(),
  ]);
  if (user.role !== "teacher") redirect("/");
  if (!Id.safeParse(classId).success || !Id.safeParse(lectureId).success) notFound();

  const [taughtClass, overview, lectures, language] = await Promise.all([
    findAccessibleClass(classId, user),
    getLectureOverview(lectureId),
    listTeacherLectures(classId),
    viewerLanguage(user),
  ]);
  if (!taughtClass || overview?.lecture.classId !== classId) notFound();

  const { teacher: t } = getMessages(language);
  const { lecture } = overview;
  const lecturePath = `/teach/${classId}/lectures/${lectureId}`;
  const view = parseLectureView(viewParam);

  return (
    <div className="h-full min-h-0 flex-1 overflow-y-auto sm:grid sm:grid-cols-[260px_minmax(0,1fr)] sm:grid-rows-[minmax(0,1fr)] sm:overflow-hidden">
      <LectureListColumn
        classId={classId}
        classCode={taughtClass.code}
        lectures={lectures}
        selectedId={lectureId}
        t={t}
        className="hidden overflow-y-auto sm:flex"
      />
      <div className="sm:overflow-y-auto">
        <div className="flex max-w-260 flex-col gap-7 px-4 pt-5 pb-10 sm:px-8 sm:pt-7 sm:pb-12">
          <div className="flex flex-col gap-2.5 sm:hidden">
            <ClassPicker />
            <LecturePicker
              classId={classId}
              lectures={lectures.map(({ id, title, status }) => ({ id, title, status }))}
              selectedId={lectureId}
            />
          </div>
          <header className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex min-w-0 flex-col gap-1">
              <p className="text-14 text-ink-soft">{headerMeta(overview, t)}</p>
              <h1 className="font-serif text-26 leading-8 font-semibold">{lecture.title}</h1>
            </div>
            <p className="text-14 font-medium whitespace-nowrap text-ink-soft">
              {t.doubtsAsked} <b className="font-semibold text-ink">{lecture.askCount}</b>
            </p>
          </header>
          {lecture.status !== "published" && (
            <UnsharedLectureBanner lectureId={lecture.id} status={lecture.status} classLabel={taughtClass.name} />
          )}
          <LectureViewTabs lecturePath={lecturePath} view={view} />
          {view === "overview" ? (
            <OverviewTab overview={overview} />
          ) : (
            <TeacherTranscript
              lines={overview.lines}
              focusedLineId={typeof lineParam === "string" ? lineParam : null}
              t={t}
            />
          )}
          <ClassCodeCard code={taughtClass.code} t={t} className="sm:hidden" />
        </div>
      </div>
    </div>
  );
}
