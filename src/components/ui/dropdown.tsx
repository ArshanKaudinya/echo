"use client";

import { cx } from "./cx";
import { useListbox, type ListboxOption } from "./use-listbox";

type DropdownWidth = "full" | "fixed";

const widthClass: Record<DropdownWidth, string> = {
  full: "w-full",
  fixed: "shrink-0",
};

/** `chip`: a small, quiet trigger for a setting beside other controls. */
type DropdownVariant = "field" | "chip";

const triggerClass: Record<DropdownVariant, string> = {
  field: "h-11 rounded-control px-3.5 text-15 text-ink",
  chip: "relative h-9 rounded-pill px-3 text-13 text-ink-soft hover:text-ink aria-expanded:text-ink before:absolute before:inset-x-0 before:-inset-y-1",
};

/** `above`: for a dropdown near the bottom of the screen, where a list below would be cut off. */
type DropdownPlacement = "below" | "above";

const placementClass: Record<DropdownPlacement, string> = {
  below: "top-full mt-1.5",
  above: "bottom-full mb-1.5",
};

/** In-app select. `label` is the visually hidden accessible name; a `fixed` dropdown takes its width from `className`. */
export function Dropdown<V extends string>({
  label,
  options,
  value,
  onChange,
  width = "full",
  variant = "field",
  placement = "below",
  id,
  className,
}: {
  label: string;
  options: readonly ListboxOption<V>[];
  value: V;
  onChange: (value: V) => void;
  width?: DropdownWidth;
  variant?: DropdownVariant;
  placement?: DropdownPlacement;
  id?: string;
  className?: string;
}) {
  const listbox = useListbox({ triggerId: id, options, value, onChange });
  const selectedLabel = options.find((option) => option.value === value)?.label;

  return (
    <div {...listbox.getRootProps()} className={cx("relative flex", widthClass[width], className)}>
      <span {...listbox.getLabelProps()} className="sr-only">
        {label}
      </span>
      <button
        {...listbox.getTriggerProps()}
        className={cx(
          "inline-flex w-full min-w-0 items-center justify-between gap-2.5 border border-control-edge bg-surface text-left font-sans font-semibold hover:border-ink aria-expanded:border-ink",
          triggerClass[variant],
        )}
      >
        <span className="truncate">{selectedLabel}</span>
        <span
          aria-hidden
          className={cx(
            "size-1.75 shrink-0 border-r-2 border-b-2 border-current",
            listbox.open ? "mt-1 -rotate-135" : "-mt-1 rotate-45",
          )}
        />
      </button>
      <div
        {...listbox.getListboxProps()}
        className={cx(
          "absolute inset-x-0 z-30 flex max-h-85 flex-col gap-0.5 overflow-y-auto rounded-menu border border-line bg-surface p-1.5 shadow-menu",
          placementClass[placement],
        )}
      >
        {options.map((option, index) => (
          <div
            key={option.value}
            {...listbox.getOptionProps(index)}
            className="flex min-h-11 shrink-0 items-center rounded-row px-3 py-2 font-sans text-15 leading-snug text-ink data-active:bg-hover-fill aria-selected:bg-hover-fill aria-selected:font-semibold"
          >
            {option.label}
          </div>
        ))}
      </div>
    </div>
  );
}
