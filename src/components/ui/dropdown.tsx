"use client";

import { cx } from "./cx";
import { useListbox, type ListboxOption } from "./use-listbox";

type DropdownWidth = "full" | "fixed";

const widthClass: Record<DropdownWidth, string> = {
  full: "w-full",
  fixed: "shrink-0",
};

/** In-app select. `label` is the visually hidden accessible name; a `fixed` dropdown takes its width from `className`. */
export function Dropdown<V extends string>({
  label,
  options,
  value,
  onChange,
  width = "full",
  id,
  className,
}: {
  label: string;
  options: readonly ListboxOption<V>[];
  value: V;
  onChange: (value: V) => void;
  width?: DropdownWidth;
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
        className="inline-flex h-11 w-full min-w-0 items-center justify-between gap-2.5 rounded-control border border-control-edge bg-surface px-3.5 text-left font-sans text-15 font-semibold text-ink hover:border-ink aria-expanded:border-ink"
      >
        <span className="truncate">{selectedLabel}</span>
        <span
          aria-hidden
          className={cx(
            "size-1.75 shrink-0 border-r-2 border-b-2 border-ink",
            listbox.open ? "mt-1 -rotate-135" : "-mt-1 rotate-45",
          )}
        />
      </button>
      <div
        {...listbox.getListboxProps()}
        className="absolute inset-x-0 top-full z-30 mt-1.5 flex max-h-85 flex-col gap-0.5 overflow-y-auto rounded-menu border border-line bg-surface p-1.5 shadow-menu"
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
