import { useId } from "react";
import { cx } from "@/components/ui/cx";
import { getMessages } from "@/i18n/messages";
import { stuckAxisMinutes, stuckBar, type StuckTone } from "./stuck-chart-scale";

const toneClass: Record<StuckTone, string> = {
  high: "bg-highlight-strong",
  medium: "bg-highlight-mid",
  low: "bg-line",
};

type StuckChartProps = { stuckByMinute: number[]; durationMs: number };

export function StuckChart({ stuckByMinute, durationMs }: StuckChartProps) {
  const copy = getMessages("en").teacherOverview;
  const headingId = useId();
  const max = Math.max(0, ...stuckByMinute);
  const axisMinutes = stuckAxisMinutes(durationMs);
  const lastAxisIndex = axisMinutes.length - 1;

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2.5">
      <h2 id={headingId} className="text-17 font-semibold">
        {copy.stuckHeading}
      </h2>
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
            {axisMinutes.map((minutes, index) => (
              <span key={index}>{index === lastAxisIndex ? copy.axisLastMinute(minutes) : minutes}</span>
            ))}
          </div>
        </div>
      )}
      <table aria-labelledby={headingId} className="sr-only">
        <thead>
          <tr>
            <th scope="col">{copy.stuckTableMinute}</th>
            <th scope="col">{copy.stuckTableDoubts}</th>
          </tr>
        </thead>
        <tbody>
          {stuckByMinute.map((value, minute) => (
            <tr key={minute}>
              <th scope="row">{copy.minuteRange(minute)}</th>
              <td>{Math.round(value * 10) / 10}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {max === 0 && <p className="text-15 text-ink-soft">{copy.noDoubtsYet}</p>}
    </section>
  );
}
