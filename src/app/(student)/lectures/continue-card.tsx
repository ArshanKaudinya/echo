import Link from "next/link";
import { useId } from "react";
import type { StudentLectureSummary } from "@/contracts/student";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ProgressBar } from "@/components/ui/progress-bar";
import { SectionLabel } from "@/components/ui/section-label";
import { useMessages } from "@/i18n/i18n-provider";
import { formatClock, formatDayMonth } from "@/app/_shared/format";

export function ContinueCard({ lecture }: { lecture: StudentLectureSummary }) {
  const t = useMessages().lectures;
  const titleId = useId();
  const positionMs = lecture.positionMs ?? 0;
  const meta = [lecture.subject, lecture.teacherName, formatDayMonth(lecture.publishedAt)].filter(Boolean).join(" · ");

  return (
    <Card className="mx-4 mt-3 flex flex-col gap-3 sm:hidden">
      <SectionLabel level={2} size={12}>
        {t.continueLabel}
      </SectionLabel>
      <div className="flex flex-col gap-0.5">
        <p id={titleId} className="font-serif text-19 leading-tight font-semibold">
          {lecture.title}
        </p>
        <p className="text-14 text-ink-soft">{meta}</p>
      </div>
      <div className="flex items-center gap-3">
        <ProgressBar size={6} value={positionMs / lecture.durationMs} label={t.played} className="flex-1" />
        <span className="font-mono text-12 leading-label font-medium text-ink-soft">
          {formatClock(positionMs)} / {formatClock(lecture.durationMs)}
        </span>
      </div>
      <Link href={`/lectures/${lecture.id}`} aria-describedby={titleId} className={buttonClass({ size: 48 })}>
        {t.resume}
      </Link>
    </Card>
  );
}
