import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { classLabel } from "@/app/_shared/class-label";
import { formatDayMonth } from "@/app/_shared/format";
import { Id } from "@/contracts/common";
import type { LectureOverview, TeacherPracticeSummary } from "@/contracts/teacher";
import { getMessages, type Messages } from "@/i18n/messages";
import { viewerLanguage } from "@/i18n/viewer-language";
import { requireSession } from "@/server/auth/session";
import { findAccessibleClass } from "@/server/classes/access";
import { findLecture } from "@/server/lectures/lectures";
import { getTeacherPracticeSummary } from "@/server/practice/practice-questions";
import { getLectureOverview } from "@/server/teacher/lecture-overview";
import { listTeacherLectures } from "@/server/teacher/teacher-lectures";
import { LectureListColumn } from "../../lecture-list-column";
import { formatLectureDuration } from "./lecture-duration";
import { LectureHeader } from "./lecture-header";
import { parseLectureView, type LectureView } from "./lecture-view";
import { LectureViewTabs } from "./lecture-view-tabs";
import { ClassDoubtChecklist } from "./class-doubt-checklist";
import { needsReply } from "./class-doubt-order";
import { KeyMomentList } from "./key-moment-list";
import { PracticeEditor } from "./practice-editor";
import { PracticeSummary } from "./practice-summary";
import { QuestionsByMinute } from "./questions-by-minute";
import { TeacherTranscript } from "./teacher-transcript";
import { UnsharedLectureBanner } from "./unshared-lecture-banner";

function headerMeta({ lecture, startedReplayCount, memberCount }: LectureOverview, t: Messages["teacher"]): string {
  const duration = formatLectureDuration(lecture.durationMs, t.durationMinutes);
  switch (lecture.status) {
    case "published": {
      const date = formatDayMonth(lecture.startedAt, "en");
      return memberCount === 0
        ? t.publishedMetaNoStudents(date, duration)
        : `${t.publishedMeta(date, duration, startedReplayCount, memberCount)} · ${t.doubtsAskedCount(lecture.askCount)}`;
    }
    case "draft":
      return t.draftMeta(duration);
    case "recording":
      return t.recordingMeta(duration);
  }
}

export async function generateMetadata({
  params,
}: PageProps<"/teach/[classId]/lectures/[lectureId]">): Promise<Metadata> {
  const [{ classId, lectureId }, user] = await Promise.all([params, requireSession()]);
  if (user.role !== "teacher" || !Id.safeParse(classId).success || !Id.safeParse(lectureId).success) return {};
  const [taughtClass, lecture] = await Promise.all([findAccessibleClass(classId, user), findLecture(lectureId, user)]);
  if (!taughtClass || lecture?.classId !== classId) return {};
  return { title: `${lecture.topic} · ${classLabel(taughtClass)}` };
}

export default async function Page({ params, searchParams }: PageProps<"/teach/[classId]/lectures/[lectureId]">) {
  const [{ classId, lectureId }, { view: viewParam, line: lineParam }, user] = await Promise.all([
    params,
    searchParams,
    requireSession(),
  ]);
  if (user.role !== "teacher") redirect("/");
  if (!Id.safeParse(classId).success || !Id.safeParse(lectureId).success) notFound();

  const [taughtClass, overview, lectures, language, practiceSummary] = await Promise.all([
    findAccessibleClass(classId, user),
    getLectureOverview(lectureId),
    listTeacherLectures(classId),
    viewerLanguage(user),
    getTeacherPracticeSummary(lectureId),
  ]);
  if (!taughtClass || overview?.lecture.classId !== classId) notFound();

  const copy = getMessages(language);
  const t = copy.teacher;
  const { lecture } = overview;
  const lecturePath = `/teach/${classId}/lectures/${lectureId}`;
  const view = parseLectureView(viewParam);

  return (
    <div className="h-full min-h-0 flex-1 overflow-y-auto sm:grid sm:grid-cols-[260px_minmax(0,1fr)] sm:grid-rows-[minmax(0,1fr)] sm:overflow-hidden">
      <LectureListColumn
        taughtClass={taughtClass}
        studentCount={overview.memberCount}
        lectures={lectures}
        selectedId={lectureId}
        copy={copy}
        className="hidden overflow-y-auto sm:flex"
      />
      <div className="sm:overflow-y-auto">
        <div className="flex max-w-260 flex-col gap-7 px-4 pt-5 pb-10 sm:px-8 sm:pt-7 sm:pb-12">
          <Link
            href={`/teach/${classId}`}
            className="-my-2 flex min-h-11 items-center gap-1.5 self-start text-15 font-semibold text-ink-soft no-underline hover:text-ink sm:hidden"
          >
            <span aria-hidden="true">←</span>
            {t.backToLectures}
          </Link>
          <LectureHeader
            lecture={{
              id: lecture.id,
              classId: lecture.classId,
              title: lecture.title,
              status: lecture.status,
            }}
            meta={headerMeta(overview, t)}
          />
          {lecture.status !== "published" && (
            <UnsharedLectureBanner
              classId={classId}
              lectureId={lecture.id}
              status={lecture.status}
              classLabel={classLabel(taughtClass)}
              coverage={overview.coverage}
            />
          )}
          <LectureViewTabs
            lecturePath={lecturePath}
            view={view}
            needsReplyCount={overview.classDoubts.filter(needsReply).length}
            titledMomentCount={overview.keyMoments.filter((moment) => moment.title !== null).length}
          >
            <LectureViewContent
              view={view}
              overview={overview}
              practiceSummary={practiceSummary}
              focusedLineId={typeof lineParam === "string" ? lineParam : null}
              copy={copy}
            />
          </LectureViewTabs>
        </div>
      </div>
    </div>
  );
}

type LectureViewContentProps = {
  view: LectureView;
  overview: LectureOverview;
  practiceSummary: TeacherPracticeSummary;
  focusedLineId: string | null;
  copy: Messages;
};

function LectureViewContent({ view, overview, practiceSummary, focusedLineId, copy }: LectureViewContentProps) {
  const { lecture, audio, lines, keyMoments } = overview;
  switch (view) {
    case "doubts": {
      const doubtLineIds = new Set(overview.classDoubts.map((doubt) => doubt.line?.id));
      const lineEndsMs = Object.fromEntries(
        lines.filter((line) => doubtLineIds.has(line.id)).map((line) => [line.id, line.endMs]),
      );
      return <ClassDoubtChecklist doubts={overview.classDoubts} audio={audio} lineEndsMs={lineEndsMs} />;
    }
    case "practice":
      return (
        <PracticeEditor lectureId={lecture.id} practice={practiceSummary.practice} triedCount={practiceSummary.triedCount}>
          <PracticeSummary summary={practiceSummary} />
        </PracticeEditor>
      );
    case "moments":
      return <KeyMomentList lectureId={lecture.id} moments={keyMoments} audio={audio} />;
    case "transcript":
      return (
        <div className="flex flex-col gap-4">
          <QuestionsByMinute
            asksByMinute={overview.asksByMinute}
            durationMs={lecture.durationMs}
            mostAsked={overview.topMoments}
          />
          <TeacherTranscript
            lectureId={lecture.id}
            lines={lines}
            audio={audio}
            keyMoments={keyMoments}
            focusedLineId={focusedLineId}
            copy={copy}
          />
        </div>
      );
  }
}
