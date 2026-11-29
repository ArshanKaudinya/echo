import { useId } from "react";
import { formatClock } from "@/app/_shared/format";
import { cx } from "@/components/ui/cx";
import { getMessages } from "@/i18n/messages";
import { stuckAxis, stuckBar, type StuckAxis, type StuckTone } from "./stuck-chart-scale";

const toneClass: Record<StuckTone, string> = {
  high: "bg-highlight-strong",
  medium: "bg-highlight-mid",
  low: "bg-line",
};

type StuckChartProps = { stuckByMinute: number[]; asksByMinute: number[]; durationMs: number };

function axisLabels(axis: StuckAxis, lastMinuteLabel: (minutes: number) => string): string[] {
  if (axis.unit === "clock") return axis.ticksMs.map(formatClock);
  const lastIndex = axis.ticks.length - 1;
  return axis.ticks.map((minutes, index) => (index === lastIndex ? lastMinuteLabel(minutes) : String(minutes)));
}

export function StuckChart({ stuckByMinute, asksByMinute, durationMs }: StuckChartProps) {
  const copy = getMessages("en").teacherOverview;
  const headingId = useId();
  const max = Math.max(0, ...stuckByMinute);
  const labels = axisLabels(stuckAxis(durationMs), copy.axisLastMinute);

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2.5">
      <div className="flex flex-col gap-1">
        <h2 id={headingId} className="text-17 font-semibold">
          {copy.asksChartHeading}
        </h2>
        <p className="text-14 leading-normal text-ink-soft">{copy.asksChartNote}</p>
      </div>
      {stuckByMinute.length > 0 && (
        <div aria-hidden="true" className="flex flex-col gap-2.5">
          <div className="flex h-24 items-end gap-0.75 border-b border-line pb-1">
            {stuckByMinute.map((value, minute) => {
              const bar = stuckBar(value, max);
              return (
                <div
                  key={minute}
                  className={cx("min-w-0.5 flex-1 rounded-t-bar", toneClass[bar.tone])}
                  style={{ height: bar.heightPx }}
                />
              );
            })}
          </div>
          <div className="flex justify-between font-mono text-11 font-medium text-ink-soft">
            {labels.map((label) => (
              <span key={label}>{label}</span>
            ))}
          </div>
        </div>
      )}
      <table aria-labelledby={headingId} className="sr-only">
        <thead>
          <tr>
            <th scope="col">{copy.asksTableMinute}</th>
            <th scope="col">{copy.asksTableCount}</th>
          </tr>
        </thead>
        <tbody>
          {asksByMinute.map((count, minute) => (
            <tr key={minute}>
              <th scope="row">{copy.minuteRange(minute)}</th>
              <td>{count}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {max === 0 && <p className="text-15 text-ink-soft">{copy.noDoubtsYet}</p>}
    </section>
  );
}
