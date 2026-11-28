"use client";

import { useState } from "react";
import type { StudentLectureSummary } from "@/contracts/student";
import { cx } from "@/components/ui/cx";
import { Dropdown } from "@/components/ui/dropdown";
import { SectionLabel } from "@/components/ui/section-label";
import { useMessages } from "@/i18n/i18n-provider";
import { ContinueCard } from "./continue-card";
import { groupLecturesByWeek, type LectureGroupKey } from "./lecture-groups";
import { continueCandidate } from "./lecture-progress";
import { LectureRow } from "./lecture-row";

/** Class subjects are never empty, so the empty string can stand for "All subjects". */
const ALL_SUBJECTS = "";

/** The scrolling list column: subject filter, the phone-only Continue card and lectures grouped by week. `className` is for layout only. */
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
  const [subject, setSubject] = useState(ALL_SUBJECTS);
  const [now] = useState(() => new Date());

  const subjects = [...new Set(lectures.flatMap((lecture) => (lecture.subject ? [lecture.subject] : [])))].sort(
    (a, b) => a.localeCompare(b),
  );
  const activeSubject = subjects.includes(subject) ? subject : ALL_SUBJECTS;
  const filtered =
    activeSubject === ALL_SUBJECTS ? lectures : lectures.filter((lecture) => lecture.subject === activeSubject);
  const candidate = showContinue && activeSubject === ALL_SUBJECTS ? continueCandidate(lectures) : null;
  const groups = groupLecturesByWeek(filtered, now);
  const groupTitle: Record<LectureGroupKey, string> = {
    thisWeek: t.thisWeek,
    lastWeek: t.lastWeek,
    earlier: t.earlier,
  };

  return (
    <nav
      aria-label={t.listLabel}
      className={cx(
        "flex min-h-0 w-full shrink-0 flex-col overflow-y-auto bg-canvas sm:w-75 sm:border-r sm:border-line lg:w-70",
        className,
      )}
    >
      {lectures.length === 0 ? (
        <p className="px-5 py-6 text-15 text-ink-soft">{t.noLectures}</p>
      ) : (
        <>
          <div className="px-4 pt-3.5 pb-1">
            <Dropdown
              label={t.subjectFilter}
              options={[
                { value: ALL_SUBJECTS, label: t.allSubjects },
                ...subjects.map((name) => ({ value: name, label: name })),
              ]}
              value={activeSubject}
              onChange={setSubject}
            />
          </div>
          {candidate && <ContinueCard lecture={candidate} />}
          <div className="flex flex-col px-3 pt-1 pb-6">
            {groups.length === 0 ? (
              <p className="px-2 py-6 text-15 text-ink-soft">{t.noLecturesForSubject}</p>
            ) : (
              groups.map((group) => (
                <section key={group.key}>
                  <SectionLabel level={2} className="px-2 pt-4 pb-1.5">
                    {groupTitle[group.key]}
                  </SectionLabel>
                  <ul className="flex flex-col gap-0.5">
                    {group.lectures.map((lecture) => (
                      <li key={lecture.id}>
                        <LectureRow lecture={lecture} selected={lecture.id === selectedId} />
                      </li>
                    ))}
                  </ul>
                </section>
              ))
            )}
          </div>
        </>
      )}
    </nav>
  );
}
