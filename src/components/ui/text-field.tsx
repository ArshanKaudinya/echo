import type { ComponentProps } from "react";
import { cx } from "./cx";

export type TextFieldVariant = "surface" | "canvas";

const variantClass: Record<TextFieldVariant, string> = {
  surface: "rounded-control bg-surface",
  canvas: "rounded-menu bg-canvas focus:bg-surface",
};

type TextFieldProps = Omit<ComponentProps<"input">, "className"> & {
  label: string;
  hideLabel?: boolean;
  variant?: TextFieldVariant;
  className?: string;
};

export function TextField({
  label,
  hideLabel = false,
  variant = "surface",
  type = "text",
  className,
  ...inputProps
}: TextFieldProps) {
  return (
    <label className={cx("flex min-w-0 flex-col gap-1.5", className)}>
      <span className={hideLabel ? "sr-only" : "text-14 font-semibold"}>{label}</span>
      <input
        type={type}
        className={cx(
          "h-12 w-full min-w-0 border border-control-edge px-3.5 text-16 placeholder:text-ink-faint focus:border-ink",
          variantClass[variant],
        )}
        {...inputProps}
      />
    </label>
  );
}
