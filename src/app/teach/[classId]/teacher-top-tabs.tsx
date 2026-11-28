"use client";

import { useSelectedLayoutSegments } from "next/navigation";
import { useMessages } from "@/i18n/i18n-provider";
import { TopTabs } from "@/components/ui/nav-tabs";
import { teacherTabs } from "./teacher-tabs";

export function TeacherTopTabs({ classId }: { classId: string }) {
  const { shell } = useMessages();
  const segments = useSelectedLayoutSegments();

  return <TopTabs label={shell.navLabel} gap="teacher" items={teacherTabs(classId, segments, shell)} />;
}
