import type { ComponentProps } from "react";
import { cx } from "./cx";

export type ProgressBarSize = 4 | 6;

const sizeClass: Record<ProgressBarSize, string> = {
  4: "h-1",
  6: "h-1.5",
};

type ProgressBarProps = Omit<ComponentProps<"div">, "children" | "role" | "aria-label"> & {
  value: number;
  label: string;
  size?: ProgressBarSize;
};

function toPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(Math.min(Math.max(value, 0), 1) * 100);
}

export function ProgressBar({ value, label, size = 4, className, ...divProps }: ProgressBarProps) {
  const percent = toPercent(value);
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      className={cx("overflow-hidden rounded-pill bg-progress-track", sizeClass[size], className)}
      {...divProps}
    >
      <div className="h-full rounded-pill bg-ink" style={{ width: `${percent}%` }} />
    </div>
  );
}
