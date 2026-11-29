import type { ComponentProps } from "react";
import { cx } from "./cx";

export type TextFieldVariant = "surface" | "canvas";
export type TextFieldRadius = "control" | "menu";

const variantClass: Record<TextFieldVariant, string> = {
  surface: "bg-surface",
  canvas: "bg-canvas focus:bg-surface",
};

const radiusClass: Record<TextFieldRadius, string> = {
  control: "rounded-control",
  menu: "rounded-menu",
};

type TextFieldProps = Omit<ComponentProps<"input">, "className"> & {
  label: string;
  hideLabel?: boolean;
  variant?: TextFieldVariant;
  radius?: TextFieldRadius;
  className?: string;
};

/** Focus shows as an ink border, so the input drops the global focus outline. */
export function TextField({
  label,
  hideLabel = false,
  variant = "surface",
  radius = "control",
  type = "text",
  className,
  ...inputProps
}: TextFieldProps) {
  return (
    <label className={cx("flex min-w-0 flex-col gap-1.5", className)}>
      <span className={hideLabel ? "sr-only" : "text-14 leading-5.75 font-semibold"}>{label}</span>
      <input
        type={type}
        className={cx(
          "h-12 w-full min-w-0 border border-control-edge px-3.5 text-16 placeholder:text-ink-faint focus:border-ink focus:outline-hidden aria-invalid:border-danger",
          variantClass[variant],
          radiusClass[radius],
        )}
        {...inputProps}
      />
    </label>
  );
}
