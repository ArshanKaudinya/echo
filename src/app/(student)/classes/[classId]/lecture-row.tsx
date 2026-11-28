import Link from "next/link";
import type { StudentLectureSummary } from "@/contracts/student";
import { cx } from "@/components/ui/cx";
import { Pill } from "@/components/ui/pill";
import { ProgressBar } from "@/components/ui/progress-bar";
import { useLanguage, useMessages } from "@/i18n/i18n-provider";
import { formatDayMonth } from "@/app/_shared/format";
import { lectureProgress } from "./lecture-progress";

const MS_PER_MINUTE = 60_000;

export function LectureRow({ lecture, selected }: { lecture: StudentLectureSummary; selected: boolean }) {
  const t = useMessages().lectures;
  const language = useLanguage();
  const progress = lectureProgress(lecture);
  const meta = [formatDayMonth(lecture.publishedAt, language), t.minutes(Math.round(lecture.durationMs / MS_PER_MINUTE))].join(" · ");

  return (
    <Link
      href={`/classes/${lecture.classId}/lectures/${lecture.id}`}
      aria-current={selected ? "page" : undefined}
      className={cx(
        "relative flex w-full flex-col gap-1.5 overflow-hidden rounded-row p-3 text-ink no-underline hover:bg-surface",
        selected &&
          "sm:bg-surface sm:ring-1 sm:ring-line sm:before:absolute sm:before:inset-y-0 sm:before:left-0 sm:before:w-1 sm:before:bg-highlight-strong",
      )}
    >
      <span className="flex items-start justify-between gap-2.5">
        <span className="flex min-w-0 flex-col gap-px">
          <span className="text-16 leading-5.25 font-semibold">{lecture.title}</span>
          <span className="text-13 text-ink-soft">{meta}</span>
        </span>
        {progress === "new" && <Pill variant="highlight">{t.newBadge}</Pill>}
        {progress === "done" && <span className="shrink-0 text-13 font-medium text-ink-soft">{t.done}</span>}
      </span>
      {progress === "partlyPlayed" && (
        <ProgressBar value={(lecture.positionMs ?? 0) / lecture.durationMs} label={t.played} className="w-full" />
      )}
    </Link>
  );
}
