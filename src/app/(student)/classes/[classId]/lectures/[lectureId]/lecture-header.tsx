import { formatDayMonth } from "@/app/_shared/format";
import type { StudentLectureSummary } from "@/contracts/student";
import { useLanguage, useMessages } from "@/i18n/i18n-provider";
import { LectureBackLink } from "./lecture-back-link";

const MS_PER_MINUTE = 60_000;

/** From `sm` the title's left padding lines it up with the transcript text past the notebook margin. */
export function LectureHeader({ lecture }: { lecture: StudentLectureSummary }) {
  const t = useMessages().lecture;
  const language = useLanguage();
  const meta = t.meta(lecture.teacherName, formatDayMonth(lecture.publishedAt, language), Math.round(lecture.durationMs / MS_PER_MINUTE));

  return (
    <header className="flex shrink-0 items-start gap-1 border-b border-paper-edge bg-surface pt-1.5 pr-3 pb-2.5 pl-1.5 sm:bg-paper sm:pt-4.5 sm:pr-6 sm:pb-3.5 sm:pl-16.5 lg:pt-5 lg:pr-10 lg:pl-23">
      <LectureBackLink />
      <div className="flex min-w-0 flex-col gap-px pt-0.75 sm:pt-0">
        <h1 className="font-serif text-17 leading-5 font-semibold sm:text-24 sm:leading-7.25">{lecture.title}</h1>
        <p className="text-14 text-ink-soft">{meta}</p>
      </div>
    </header>
  );
}
