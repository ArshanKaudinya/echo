import Link from "next/link";
import { formatDayMonth } from "@/app/_shared/format";
import type { TeacherLectureSummary } from "@/contracts/teacher";
import { cx } from "@/components/ui/cx";
import { SectionLabel } from "@/components/ui/section-label";
import type { Messages } from "@/i18n/messages";

function listMeta(lecture: TeacherLectureSummary, t: Messages["teacher"]): string {
  switch (lecture.status) {
    case "published":
      return t.listMeta(formatDayMonth(lecture.startedAt, "en"), lecture.askCount);
    case "draft":
      return t.listMetaDraft;
    case "recording":
      return t.listMetaRecording;
  }
}

export function LectureList({
  classId,
  lectures,
  selectedId,
  t,
  className,
}: {
  classId: string;
  lectures: TeacherLectureSummary[];
  selectedId: string | null;
  t: Messages["teacher"];
  className?: string;
}) {
  return (
    <nav aria-labelledby="your-lectures" className={cx("flex flex-col gap-0.5", className)}>
      <SectionLabel level={2} id="your-lectures" className="px-2 py-1.5">
        {t.yourLectures}
      </SectionLabel>
      {lectures.map((lecture) => {
        const selected = lecture.id === selectedId;
        return (
          <Link
            key={lecture.id}
            href={`/teach/${classId}/lectures/${lecture.id}`}
            aria-current={selected ? "page" : undefined}
            className={cx(
              "relative flex flex-col gap-0.5 overflow-hidden rounded-row p-3 no-underline",
              selected
                ? "bg-surface ring-1 ring-line before:absolute before:inset-y-0 before:left-0 before:w-1 before:bg-highlight-strong"
                : "hover:bg-surface",
            )}
          >
            <span className="text-15 leading-5 font-semibold">{lecture.title}</span>
            <span className="text-13 text-ink-soft">{listMeta(lecture, t)}</span>
          </Link>
        );
      })}
    </nav>
  );
}
