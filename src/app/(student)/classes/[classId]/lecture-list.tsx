"use client";

import { useState } from "react";
import type { StudentLectureSummary } from "@/contracts/student";
import { cx } from "@/components/ui/cx";
import { SectionLabel } from "@/components/ui/section-label";
import { useMessages } from "@/i18n/i18n-provider";
import { ContinueCard } from "./continue-card";
import { groupLecturesByWeek, type LectureGroupKey } from "./lecture-groups";
import { continueCandidate } from "./lecture-progress";
import { LectureRow } from "./lecture-row";

/** The scrolling list column of one class: the Continue card below `lg` and lectures grouped by week. `className` is for layout only. */
export function LectureList({
  lectures,
  selectedId,
  showContinue,
  className,
}: {
  lectures: StudentLectureSummary[];
  selectedId: string | null;
  showContinue: boolean;
  className?: string;
}) {
  const t = useMessages().lectures;
  const [now] = useState(() => new Date());

  const candidate = showContinue ? continueCandidate(lectures) : null;
  const groups = groupLecturesByWeek(lectures, now);
  const groupTitle: Record<LectureGroupKey, string> = {
    thisWeek: t.thisWeek,
    lastWeek: t.lastWeek,
    earlier: t.earlier,
  };

  return (
    <nav
      aria-label={t.listLabel}
      className={cx(
        "flex min-h-0 w-full shrink-0 flex-col overflow-y-auto bg-canvas lg:w-70 lg:border-r lg:border-line",
        className,
      )}
    >
      <div className="mx-auto flex w-full max-w-160 flex-col">
        {lectures.length === 0 ? (
          <p className="px-5 py-6 text-15 text-ink-soft">{t.noLectures}</p>
        ) : (
          <>
            {candidate && <ContinueCard lecture={candidate} size="list" className="mx-4 mt-3.5 lg:hidden" />}
            <div className="flex flex-col px-3 pt-1 pb-6">
              {groups.map((group) => (
                <section key={group.key}>
                  <SectionLabel className="px-2 pt-4 pb-1.5">{groupTitle[group.key]}</SectionLabel>
                  <ul className="flex flex-col gap-0.5">
                    {group.lectures.map((lecture) => (
                      <li key={lecture.id}>
                        <LectureRow lecture={lecture} selected={lecture.id === selectedId} />
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </>
        )}
      </div>
    </nav>
  );
}
