"use client";

import Link from "next/link";
import { useId } from "react";
import type { StudentLectureSummary } from "@/contracts/student";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cx } from "@/components/ui/cx";
import { ProgressBar } from "@/components/ui/progress-bar";
import { SectionLabel } from "@/components/ui/section-label";
import { useLanguage, useMessages } from "@/i18n/i18n-provider";
import { formatClock, formatDayMonth } from "@/app/_shared/format";
import { continueAction, type ContinueAction } from "./lecture-progress";

const MS_PER_MINUTE = 60_000;

export type ContinueCardSize = "list" | "overview";

const titleClass: Record<ContinueCardSize, string> = {
  list: "text-19 leading-tight",
  overview: "text-24 leading-7.25",
};

const cardClass: Record<ContinueCardSize, string> = {
  list: "gap-3",
  overview: "gap-4",
};

/** `className` is for layout only. */
export function ContinueCard({
  lecture,
  size,
  className,
}: {
  lecture: StudentLectureSummary;
  size: ContinueCardSize;
  className?: string;
}) {
  const t = useMessages().lectures;
  const language = useLanguage();
  const titleId = useId();
  const positionMs = lecture.positionMs ?? 0;
  const action = continueAction(lecture);
  const actionLabel: Record<ContinueAction, string> = { start: t.start, resume: t.resume };
  const meta = [formatDayMonth(lecture.publishedAt, language), t.minutes(Math.round(lecture.durationMs / MS_PER_MINUTE))].join(" · ");

  return (
    <Card padding={size === "overview" ? 18 : 16} className={cx("flex flex-col", cardClass[size], className)}>
      <SectionLabel level={2} size={12}>
        {t.continueLabel}
      </SectionLabel>
      <div className="flex flex-col gap-0.5">
        <p id={titleId} className={cx("font-serif font-semibold", titleClass[size])}>
          {lecture.title}
        </p>
        <p className="text-14 text-ink-soft">{meta}</p>
      </div>
      {action === "resume" && (
        <div className="flex items-center gap-3">
          <ProgressBar size={6} value={positionMs / lecture.durationMs} label={t.played} className="flex-1" />
          <span className="font-mono text-12 leading-label font-medium text-ink-soft">
            {formatClock(positionMs)} / {formatClock(lecture.durationMs)}
          </span>
        </div>
      )}
      <Link
        href={`/classes/${lecture.classId}/lectures/${lecture.id}`}
        aria-describedby={titleId}
        className={cx(buttonClass({ size: 48 }), size === "overview" && "self-start")}
      >
        {actionLabel[action]}
      </Link>
    </Card>
  );
}
