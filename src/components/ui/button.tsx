import type { ComponentProps } from "react";
import { cx } from "./cx";
import { PulseDots } from "./loading-dots";

export type ButtonVariant = "primary" | "outline" | "quiet" | "danger";
export type ButtonSize = 32 | 36 | 44 | 48 | 52;
export type ButtonShape = "rect" | "pill";

const variantClass: Record<ButtonVariant, string> = {
  primary: "bg-ink text-canvas hover:not-disabled:bg-ink-hover",
  outline: "border-strong border-ink bg-surface text-ink hover:not-disabled:bg-canvas",
  quiet: "border border-control-edge bg-surface text-ink hover:not-disabled:bg-canvas",
  danger: "text-danger",
};

const sizeClass: Record<ButtonSize, string> = {
  32: "h-8 px-3 text-13 before:absolute before:inset-x-0 before:-inset-y-1.5",
  36: "h-9 px-3.5 text-14 before:absolute before:inset-x-0 before:-inset-y-1",
  44: "h-11 px-4 text-15",
  48: "h-12 px-4.5 text-16",
  52: "h-13 px-5 text-16",
};

const rectRadiusClass: Record<ButtonSize, string> = {
  32: "rounded-small",
  36: "rounded-row",
  44: "rounded-row",
  48: "rounded-control",
  52: "rounded-control",
};

export type ButtonLook = { variant?: ButtonVariant; size?: ButtonSize; shape?: ButtonShape };

/** Button classes for elements that must look like a button, such as a Next `<Link>`. */
export function buttonClass({ variant = "primary", size = 44, shape = "rect" }: ButtonLook = {}): string {
  return cx(
    "relative inline-flex items-center justify-center gap-2 whitespace-nowrap font-semibold no-underline",
    "disabled:not-aria-busy:opacity-50 aria-busy:cursor-progress",
    variantClass[variant],
    sizeClass[size],
    shape === "pill" ? "rounded-pill" : rectRadiusClass[size],
  );
}

type ButtonProps = ComponentProps<"button"> & ButtonLook & { pending?: boolean };

export function Button({
  variant,
  size,
  shape,
  pending = false,
  disabled = false,
  type = "button",
  className,
  children,
  ...buttonProps
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || pending}
      aria-busy={pending || undefined}
      className={cx(buttonClass({ variant, size, shape }), className)}
      {...buttonProps}
    >
      <span className={cx("inline-flex items-center gap-2", pending && "opacity-0")}>{children}</span>
      {pending && (
        <span className="absolute inset-0 flex items-center justify-center">
          <PulseDots />
        </span>
      )}
    </button>
  );
}
