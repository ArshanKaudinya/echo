import type { ComponentProps } from "react";
import { cx } from "./cx";

export type PillVariant = "highlight" | "success" | "neutral";
export type PillSize = 12 | 13;

const variantClass: Record<PillVariant, string> = {
  highlight: "bg-highlight",
  success: "bg-success",
  neutral: "bg-progress-track",
};

const sizeClass: Record<PillSize, string> = {
  12: "px-2.25 py-0.5 text-12",
  13: "px-2.5 py-1 text-13",
};

type PillProps = ComponentProps<"span"> & { variant: PillVariant; size?: PillSize };

export function Pill({ variant, size = 12, className, ...spanProps }: PillProps) {
  return (
    <span
      className={cx(
        "inline-flex shrink-0 items-center rounded-pill font-semibold text-ink",
        variantClass[variant],
        sizeClass[size],
        className,
      )}
      {...spanProps}
    />
  );
}
