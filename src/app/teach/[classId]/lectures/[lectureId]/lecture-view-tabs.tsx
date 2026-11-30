"use client";

import { useRouter } from "next/navigation";
import { useOptimistic, useTransition, type ReactNode } from "react";
import { Tabs, tabId, tabPanelId } from "@/components/ui/tabs";
import { useMessages } from "@/i18n/i18n-provider";
import { lectureViewHref, type LectureView } from "./lecture-view";

const ID_PREFIX = "lecture-view";

type LectureViewTabsProps = {
  lecturePath: string;
  view: LectureView;
  needsReplyCount: number;
  titledMomentCount: number;
  /** The server-rendered content of `view` */
  children: ReactNode;
};

/** One view of the lecture at a time, kept in the URL so a link or a reload opens the same one. */
export function LectureViewTabs({ lecturePath, view, needsReplyCount, titledMomentCount, children }: LectureViewTabsProps) {
  const copy = useMessages().teacherOverview;
  const router = useRouter();
  const [shownView, showView] = useOptimistic(view);
  const [, startTransition] = useTransition();

  function changeView(next: LectureView) {
    startTransition(() => {
      showView(next);
      router.replace(lectureViewHref(lecturePath, next), { scroll: false });
    });
  }

  return (
    <div className="flex flex-col gap-5">
      <Tabs
        label={copy.viewsLabel}
        idPrefix={ID_PREFIX}
        tabs={[
          { value: "doubts", label: copy.needsReplyTab, count: needsReplyCount },
          { value: "practice", label: copy.practiceTab },
          { value: "moments", label: copy.keyMomentsTab, count: titledMomentCount },
          { value: "transcript", label: copy.transcriptTab },
        ]}
        selected={shownView}
        onSelect={changeView}
      />
      <div role="tabpanel" id={tabPanelId(ID_PREFIX, view)} aria-labelledby={tabId(ID_PREFIX, view)} tabIndex={-1}>
        {children}
      </div>
    </div>
  );
}
