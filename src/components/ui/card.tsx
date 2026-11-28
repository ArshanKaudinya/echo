import type { ComponentProps } from "react";
import { cx } from "./cx";

export type CardPadding = 0 | 16 | 18;

const paddingClass: Record<CardPadding, string> = {
  0: "overflow-hidden",
  16: "p-4",
  18: "p-4.5",
};

type CardProps = ComponentProps<"div"> & { padding?: CardPadding };

export function Card({ padding = 16, className, ...divProps }: CardProps) {
  return (
    <div
      className={cx("rounded-card border border-line bg-surface", paddingClass[padding], className)}
      {...divProps}
    />
  );
}
