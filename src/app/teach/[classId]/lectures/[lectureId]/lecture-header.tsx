"use client";

import { useOptimistic, useRef, useState } from "react";
import type { TeacherLectureSummary } from "@/contracts/teacher";
import { cx } from "@/components/ui/cx";
import { useMessages } from "@/i18n/i18n-provider";
import { LectureActionsMenu } from "./lecture-actions-menu";
import { RenameLectureForm } from "./rename-lecture-form";

type LectureHeaderProps = {
  lecture: Pick<TeacherLectureSummary, "id" | "classId" | "title" | "status" | "askCount">;
  meta: string;
};

export function LectureHeader({ lecture, meta }: LectureHeaderProps) {
  const { teacher: t } = useMessages();
  const [renaming, setRenaming] = useState(false);
  const [shownTitle, showTitle] = useOptimistic(lecture.title);
  const focusHeadingOnMount = useRef(false);

  function finishRenaming() {
    focusHeadingOnMount.current = true;
    setRenaming(false);
  }

  return (
    <header className="flex items-start gap-2">
      <div className="flex min-w-0 flex-1 flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div className={cx("flex min-w-0 grow flex-col gap-1", renaming && "basis-full")}>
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
        <p className="text-14 font-medium whitespace-nowrap text-ink-soft">
          {t.doubtsAsked} <b className="font-semibold text-ink">{lecture.askCount}</b>
        </p>
      </div>
      {!renaming && <LectureActionsMenu lecture={lecture} onRename={() => setRenaming(true)} />}
    </header>
  );
}
