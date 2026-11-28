import type { ComponentProps, ReactNode } from "react";
import { cx } from "./cx";

export type IconButtonVariant = "ghost" | "primary";
export type IconButtonSize = 28 | 40 | 44;
export type IconButtonShape = "square" | "circle";

const variantClass: Record<IconButtonVariant, string> = {
  ghost: "hover:not-disabled:bg-progress-track",
  primary: "bg-ink text-canvas hover:not-disabled:bg-ink-hover",
};

const sizeClass: Record<IconButtonSize, string> = {
  28: "size-7 before:absolute before:-inset-2",
  40: "size-10 before:absolute before:-inset-0.5",
  44: "size-tap",
};

const squareRadiusClass: Record<IconButtonSize, string> = {
  28: "rounded-small",
  40: "rounded-row",
  44: "rounded-control",
};

type IconButtonProps = Omit<ComponentProps<"button">, "aria-label" | "children"> & {
  label: string;
  children: ReactNode;
  variant?: IconButtonVariant;
  size?: IconButtonSize;
  shape?: IconButtonShape;
};

export function IconButton({
  label,
  variant = "ghost",
  size = 44,
  shape = "square",
  type = "button",
  className,
  children,
  ...buttonProps
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      className={cx(
        "relative inline-flex shrink-0 items-center justify-center disabled:opacity-50",
        variantClass[variant],
        sizeClass[size],
        shape === "circle" ? "rounded-pill" : squareRadiusClass[size],
        className,
      )}
      {...buttonProps}
    >
      {children}
    </button>
  );
}
