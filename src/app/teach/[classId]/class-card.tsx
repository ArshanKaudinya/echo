import type { ClassSummary } from "@/contracts/classes";
import { Card } from "@/components/ui/card";
import { cx } from "@/components/ui/cx";
import { SectionLabel } from "@/components/ui/section-label";
import type { Messages } from "@/i18n/messages";
import { CopyCodeButton } from "./copy-code-button";
import { ShareInviteButton } from "./share-invite-button";
import { ShowCodeButton } from "./show-code-button";

type ClassCardProps = {
  taughtClass: Pick<ClassSummary, "name" | "code">;
  studentCount: number;
  copy: Pick<Messages, "teacher" | "teacherHome">;
  className?: string;
};

export function ClassCard({ taughtClass, studentCount, copy, className }: ClassCardProps) {
  const { teacher, teacherHome } = copy;

  return (
    <Card padding={18} className={cx("flex flex-col gap-4", className)}>
      <div className="flex flex-col gap-1.5">
        <SectionLabel level={2}>{teacher.classCode}</SectionLabel>
        <p className="font-mono text-30 leading-9 font-semibold tracking-widest">{taughtClass.code}</p>
        <p className={cx("text-15 leading-snug", studentCount > 0 ? "font-semibold" : "text-ink-soft")}>
          {studentCount > 0 ? teacherHome.studentsJoined(studentCount) : teacherHome.noStudents}
        </p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <ShareInviteButton code={taughtClass.code} className="col-span-2" />
        <CopyCodeButton code={taughtClass.code} size={44} />
        <ShowCodeButton code={taughtClass.code} classLabel={taughtClass.name} />
      </div>
    </Card>
  );
}
