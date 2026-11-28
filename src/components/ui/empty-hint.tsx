import type { ComponentProps } from "react";
import { cx } from "./cx";

export type EmptyHintSize = 15 | 16;

const sizeClass: Record<EmptyHintSize, string> = {
  15: "rounded-menu p-4 text-15",
  16: "rounded-card p-5 text-16",
};

type EmptyHintProps = ComponentProps<"p"> & { size?: EmptyHintSize };

export function EmptyHint({ size = 15, className, ...paragraphProps }: EmptyHintProps) {
  return (
    <p
      className={cx(
        "border border-dashed border-control-edge leading-normal text-ink-soft",
        sizeClass[size],
        className,
      )}
      {...paragraphProps}
    />
  );
}
