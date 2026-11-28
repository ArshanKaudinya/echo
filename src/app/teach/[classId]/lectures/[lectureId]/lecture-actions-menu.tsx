"use client";

import { useState } from "react";
import type { TeacherLectureSummary } from "@/contracts/teacher";
import { MenuButton, type MenuItem } from "@/components/ui/menu";
import { useToast } from "@/components/ui/toast";
import { useMessages } from "@/i18n/i18n-provider";
import { DiscardLectureSheet } from "./discard-lecture-sheet";
import { UnshareLectureSheet } from "./unshare-lecture-sheet";

type LectureActionsMenuProps = {
  lecture: Pick<TeacherLectureSummary, "id" | "classId" | "status">;
  onRename: () => void;
};

type OpenSheet = "unshare" | "discard" | null;

export function LectureActionsMenu({ lecture, onRename }: LectureActionsMenuProps) {
  const { teacher: t } = useMessages();
  const showToast = useToast();
  const [openSheet, setOpenSheet] = useState<OpenSheet>(null);

  async function copyStudentLink() {
    try {
      await navigator.clipboard.writeText(`${location.origin}/classes/${lecture.classId}/lectures/${lecture.id}`);
      showToast(t.studentLinkCopied);
    } catch {
      showToast(t.studentLinkCopyFailed);
    }
  }

  const rename: MenuItem = { kind: "action", label: t.rename, onSelect: onRename };
  const items: Record<TeacherLectureSummary["status"], MenuItem[]> = {
    published: [
      rename,
      { kind: "action", label: t.copyStudentLink, onSelect: copyStudentLink },
      { kind: "action", label: t.unshare, onSelect: () => setOpenSheet("unshare") },
    ],
    draft: [rename, { kind: "action", label: t.discard, onSelect: () => setOpenSheet("discard") }],
    recording: [rename],
  };

  const closeSheet = (open: boolean) => setOpenSheet((current) => (open ? current : null));

  return (
    <>
      <MenuButton
        label={t.lectureActions}
        align="end"
        trigger={
          <span aria-hidden="true" className="text-20 leading-none text-ink-soft">
            ⋯
          </span>
        }
        items={items[lecture.status]}
      />
      {lecture.status === "published" && (
        <UnshareLectureSheet lectureId={lecture.id} open={openSheet === "unshare"} onOpenChange={closeSheet} />
      )}
      {lecture.status === "draft" && (
        <DiscardLectureSheet
          classId={lecture.classId}
          lectureId={lecture.id}
          open={openSheet === "discard"}
          onOpenChange={closeSheet}
        />
      )}
    </>
  );
}
