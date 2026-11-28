import type { ClassSummary } from "@/contracts/classes";
import type { TeacherLectureSummary } from "@/contracts/teacher";
import { cx } from "@/components/ui/cx";
import type { Messages } from "@/i18n/messages";
import { ClassCard } from "./class-card";
import { LectureList } from "./lecture-list";

type LectureListColumnProps = {
  taughtClass: Pick<ClassSummary, "id" | "name" | "subject" | "code">;
  studentCount: number;
  lectures: TeacherLectureSummary[];
  selectedId: string | null;
  copy: Pick<Messages, "teacher" | "teacherHome">;
  className?: string;
};

/** The same left column on the class page and on every lecture page: the lectures, then the class card. */
export function LectureListColumn({ taughtClass, studentCount, lectures, selectedId, copy, className }: LectureListColumnProps) {
  return (
    <div className={cx("flex-col gap-6 border-line px-3 py-3.5 sm:border-r", className)}>
      <LectureList classId={taughtClass.id} lectures={lectures} selectedId={selectedId} t={copy.teacher} />
      <ClassCard taughtClass={taughtClass} studentCount={studentCount} copy={copy} className="mt-auto" />
    </div>
  );
}
