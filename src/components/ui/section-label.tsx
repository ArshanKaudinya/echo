import type { HTMLAttributes } from "react";
import { cx } from "./cx";

export type SectionLabelSize = 11 | 12;
export type SectionLabelLevel = 2 | 3 | 4 | 5 | 6;

const sizeClass: Record<SectionLabelSize, string> = {
  11: "text-11",
  12: "text-12",
};

type SectionLabelProps = HTMLAttributes<HTMLElement> & { level?: SectionLabelLevel; size?: SectionLabelSize };

export function SectionLabel({ level, size = 11, className, ...elementProps }: SectionLabelProps) {
  const Element = level ? (`h${level}` as const) : "p";
  return (
    <Element
      className={cx(
        "font-mono leading-label font-medium uppercase tracking-label text-ink-soft",
        sizeClass[size],
        className,
      )}
      {...elementProps}
    />
  );
}
