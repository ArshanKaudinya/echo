"use client";

import { useSelectedLayoutSegments } from "next/navigation";
import { useMessages } from "@/i18n/i18n-provider";
import { TopTabs } from "@/components/ui/nav-tabs";
import { TeacherHeader } from "../teacher-header";
import { ClassPicker } from "./class-picker";
import { teacherTabs } from "./teacher-tabs";

/** Below `sm` the class picker is not here: each page puts it at the top of its scrolling column. */
export function ClassHeader({ teacherName, classId }: { teacherName: string; classId: string }) {
  const { shell } = useMessages();
  const segments = useSelectedLayoutSegments();

  return (
    <TeacherHeader
      teacherName={teacherName}
      classPicker={<ClassPicker width="fixed" className="w-57.5" />}
      tabs={<TopTabs label={shell.navLabel} gap="teacher" items={teacherTabs(classId, segments, shell)} />}
    />
  );
}
