import { AccountMenu } from "@/components/account-menu";
import { AppHeader } from "@/components/app-header";
import type { AppLanguage } from "@/contracts/enums";
import { ClassPicker } from "./class-picker";
import { RecordLectureLink } from "./record-lecture-link";

export function ClassHeader({
  teacherName,
  classId,
  language,
}: {
  teacherName: string;
  classId: string;
  language: AppLanguage;
}) {
  return (
    <AppHeader
      language={language}
      homeHref="/teach"
      classSwitcher={<ClassPicker width="fixed" className="w-45 min-w-0 sm:w-57.5" />}
      action={<RecordLectureLink classId={classId} />}
      account={<AccountMenu name={teacherName} role="teacher" />}
      className="in-data-recording:hidden"
    />
  );
}
