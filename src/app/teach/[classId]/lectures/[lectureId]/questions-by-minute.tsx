import { formatClock } from "@/app/_shared/format";
import type { TeacherLine } from "@/contracts/teacher";
import { getMessages } from "@/i18n/messages";
import { asksSummary, isTooShortForChart } from "./asks-summary";
import { MostAskedLines } from "./most-asked-lines";
import { StuckChart } from "./stuck-chart";

type QuestionsByMinuteProps = {
  asksByMinute: number[];
  durationMs: number;
  /** The most-asked lines, most asked first */
  mostAsked: TeacherLine[];
};

/** Where students got stuck, folded away above the transcript: a chart, or one sentence for a short lecture. */
export function QuestionsByMinute({ asksByMinute, durationMs, mostAsked }: QuestionsByMinuteProps) {
  const copy = getMessages("en").teacherOverview;
  const summary = asksSummary(asksByMinute, mostAsked);
  if (summary.kind === "none") {
    return (
      <div className="flex min-h-12 flex-wrap items-baseline justify-between gap-x-3 rounded-card border border-line bg-surface px-4 py-2.5">
        <h2 className="text-15 font-semibold">{copy.asksChartHeading}</h2>
        <p className="text-14 text-ink-soft">{copy.noDoubtsYet}</p>
      </div>
    );
  }
  const sentence = (summary.onTopLineOnly ? copy.questionsAround : copy.questionsMostAround)(
    summary.count,
    formatClock(summary.atMs),
  );

  return (
    <details className="group rounded-card border border-line bg-surface">
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 px-4 py-2.5 [&::-webkit-details-marker]:hidden">
        <span aria-hidden="true" className="text-13 text-ink-soft transition-transform group-open:rotate-90 motion-reduce:transition-none">
          ▸
        </span>
        <span className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-3">
          <span className="text-15 font-semibold">{copy.asksChartHeading}</span>
          <span className="text-14 text-ink-soft">{sentence}</span>
        </span>
      </summary>
      <div className="flex flex-col gap-6 border-t border-line px-4 pt-4 pb-5">
        {!isTooShortForChart(durationMs) && <StuckChart asksByMinute={asksByMinute} durationMs={durationMs} />}
        <MostAskedLines lines={mostAsked} />
      </div>
    </details>
  );
}
