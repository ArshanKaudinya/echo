import Link from "next/link";
import { formatDayMonth } from "@/app/_shared/format";
import type { TeacherLectureSummary } from "@/contracts/teacher";
import { cx } from "@/components/ui/cx";
import { SectionLabel } from "@/components/ui/section-label";
import type { Messages } from "@/i18n/messages";
import { ClassCodeCard } from "./class-code-card";

function listMeta(lecture: TeacherLectureSummary, t: Messages["teacher"]): string {
  switch (lecture.status) {
    case "published":
      return t.listMeta(formatDayMonth(lecture.startedAt), lecture.askCount);
    case "draft":
      return t.listMetaDraft;
    case "recording":
      return t.listMetaRecording;
  }
}

export function LectureListColumn({
  classId,
  classCode,
  lectures,
  selectedId,
  t,
  className,
}: {
  classId: string;
  classCode: string;
  lectures: TeacherLectureSummary[];
  selectedId: string;
  t: Messages["teacher"];
  className?: string;
}) {
  return (
    <div className={cx("flex-col gap-6 border-r border-line px-3 py-3.5", className)}>
      <nav aria-labelledby="your-lectures" className="flex flex-col gap-0.5">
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
      <ClassCodeCard code={classCode} t={t} className="mt-auto" />
    </div>
  );
}
