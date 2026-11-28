import { useId } from "react";
import { TEXT_SIZES, type TextSize } from "@/contracts/enums";
import { cx } from "./cx";

const glyphSizeClass: Record<TextSize, string> = {
  S: "text-14",
  M: "text-17",
  L: "text-20",
};

type TextSizePickerProps = {
  value: TextSize;
  onChange: (value: TextSize) => void;
  legend: string;
  optionLabels: Record<TextSize, string>;
  className?: string;
};

export function TextSizePicker({ value, onChange, legend, optionLabels, className }: TextSizePickerProps) {
  const name = useId();
  return (
    <fieldset className={cx("flex min-w-0 items-center justify-between gap-3", className)}>
      {/* A floated legend is laid out as an ordinary flex item, so it can sit beside the options. */}
      <legend className="float-left text-15 font-semibold">{legend}</legend>
      <div className="flex gap-1.5">
        {TEXT_SIZES.map((size) => (
          <label
            key={size}
            className={cx(
              "relative flex h-10 w-11 cursor-pointer items-center justify-center rounded-row border border-control-edge bg-surface font-semibold text-ink",
              "has-checked:border-ink has-checked:bg-ink has-checked:text-canvas",
              "has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink",
              glyphSizeClass[size],
            )}
          >
            <input
              type="radio"
              className="sr-only"
              name={name}
              value={size}
              aria-label={optionLabels[size]}
              checked={size === value}
              onChange={() => onChange(size)}
            />
            <span aria-hidden="true">A</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
