"use client";

import { useSelectedLayoutSegments } from "next/navigation";
import { useMessages } from "@/i18n/i18n-provider";
import { BottomNav } from "@/components/ui/nav-tabs";
import { teacherTabs } from "./teacher-tabs";

export function TeacherBottomNav({ classId }: { classId: string }) {
  const { shell } = useMessages();
  const segments = useSelectedLayoutSegments();

  return (
    <BottomNav
      label={shell.navLabel}
      items={teacherTabs(classId, segments, shell)}
      className="shrink-0 sm:hidden in-data-recording:hidden"
    />
  );
}
