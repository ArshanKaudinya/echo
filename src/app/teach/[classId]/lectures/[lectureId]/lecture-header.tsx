"use client";

import { useOptimistic, useRef, useState } from "react";
import type { TeacherLectureSummary } from "@/contracts/teacher";
import { LectureActionsMenu } from "./lecture-actions-menu";
import { RenameLectureForm } from "./rename-lecture-form";

type LectureHeaderProps = {
  lecture: Pick<TeacherLectureSummary, "id" | "classId" | "title" | "status">;
  meta: string;
};

export function LectureHeader({ lecture, meta }: LectureHeaderProps) {
  const [renaming, setRenaming] = useState(false);
  const [shownTitle, showTitle] = useOptimistic(lecture.title);
  const focusHeadingOnMount = useRef(false);

  function finishRenaming() {
    focusHeadingOnMount.current = true;
    setRenaming(false);
  }

  return (
    <header className="flex items-start gap-2">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="text-14 text-ink-soft">{meta}</p>
        {renaming ? (
          <RenameLectureForm
            lectureId={lecture.id}
            title={lecture.title}
            onRenamed={(title) => {
              showTitle(title);
              finishRenaming();
            }}
            onCancel={finishRenaming}
          />
        ) : (
          <h1
            ref={(heading) => {
              if (!heading || !focusHeadingOnMount.current) return;
              focusHeadingOnMount.current = false;
              heading.focus();
            }}
            tabIndex={-1}
            className="font-serif text-26 leading-8 font-semibold"
          >
            {shownTitle}
          </h1>
        )}
      </div>
      {!renaming && <LectureActionsMenu lecture={lecture} onRename={() => setRenaming(true)} />}
    </header>
  );
}
