import type { ClassSummary } from "@/contracts/classes";
import { Card } from "@/components/ui/card";
import { cx } from "@/components/ui/cx";
import { SectionLabel } from "@/components/ui/section-label";
import type { Messages } from "@/i18n/messages";
import { classLabel } from "@/app/_shared/class-label";
import { CopyCodeButton } from "./copy-code-button";
import { NewCodeButton } from "./new-code-button";
import { RenameClassButton } from "./rename-class-button";
import { ShareInviteButton } from "./share-invite-button";
import { ShowCodeButton } from "./show-code-button";

type ClassCardProps = {
  taughtClass: Pick<ClassSummary, "id" | "name" | "subject" | "code">;
  studentCount: number;
  copy: Pick<Messages, "teacher" | "teacherHome">;
  className?: string;
};

/** Everything about the class itself: its code, who has joined, inviting more, editing its name and replacing its code. One per screen. */
export function ClassCard({ taughtClass, studentCount, copy, className }: ClassCardProps) {
  const { teacher, teacherHome } = copy;

  return (
    <Card padding={16} className={cx("flex flex-col gap-3.5", className)}>
      <div className="flex flex-col gap-1">
        <SectionLabel level={2}>{teacher.classCode}</SectionLabel>
        <p className="font-mono text-26 leading-8 font-semibold tracking-widest">{taughtClass.code}</p>
        <p className={cx("text-14 leading-snug", studentCount > 0 ? "font-semibold" : "text-ink-soft")}>
          {studentCount > 0 ? teacherHome.studentsJoined(studentCount) : teacherHome.noStudents}
        </p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <ShareInviteButton code={taughtClass.code} className="col-span-2" />
        <CopyCodeButton code={taughtClass.code} size={44} />
        <ShowCodeButton code={taughtClass.code} classLabel={classLabel(taughtClass)} />
      </div>
      <div className="flex flex-wrap justify-center gap-x-1">
        <RenameClassButton classId={taughtClass.id} name={taughtClass.name} subject={taughtClass.subject} />
        <NewCodeButton classId={taughtClass.id} />
      </div>
    </Card>
  );
}
