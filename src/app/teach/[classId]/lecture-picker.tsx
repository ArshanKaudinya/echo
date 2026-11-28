"use client";

import { useRouter } from "next/navigation";
import type { TeacherLectureSummary } from "@/contracts/teacher";
import { Dropdown } from "@/components/ui/dropdown";
import { useMessages } from "@/i18n/i18n-provider";

type PickerLecture = Pick<TeacherLectureSummary, "id" | "title" | "status">;

export function LecturePicker({
  classId,
  lectures,
  selectedId,
}: {
  classId: string;
  lectures: PickerLecture[];
  selectedId: string;
}) {
  const { teacher: t } = useMessages();
  const router = useRouter();

  return (
    <Dropdown
      label={t.lecturePicker}
      options={lectures.map((lecture) => ({
        value: lecture.id,
        label: lecture.status === "published" ? lecture.title : t.draftOption(lecture.title),
      }))}
      value={selectedId}
      onChange={(lectureId) => router.push(`/teach/${classId}/lectures/${lectureId}`)}
    />
  );
}
