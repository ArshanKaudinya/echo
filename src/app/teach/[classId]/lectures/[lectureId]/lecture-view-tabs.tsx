"use client";

import { useRouter } from "next/navigation";
import { useOptimistic, useTransition } from "react";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { useMessages } from "@/i18n/i18n-provider";
import { lectureViewHref, type LectureView } from "./lecture-view";

export function LectureViewTabs({ lecturePath, view }: { lecturePath: string; view: LectureView }) {
  const { teacher: t } = useMessages();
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
    <SegmentedControl
      legend={t.view}
      hideLegend
      name="lecture-view"
      layout="fit"
      options={[
        { value: "overview", label: t.overview },
        { value: "transcript", label: t.transcript },
      ]}
      value={shownView}
      onChange={changeView}
    />
  );
}
