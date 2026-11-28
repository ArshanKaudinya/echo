import type { TeacherLectureSummary } from "@/contracts/teacher";
import { cx } from "@/components/ui/cx";
import type { Messages } from "@/i18n/messages";
import { ClassCodeCard } from "./class-code-card";
import { LectureList } from "./lecture-list";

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
      <LectureList classId={classId} lectures={lectures} selectedId={selectedId} t={t} />
      <ClassCodeCard code={classCode} t={t} className="mt-auto" />
    </div>
  );
}
