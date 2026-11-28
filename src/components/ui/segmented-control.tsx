import { cx } from "./cx";

export type SegmentedOption<V extends string> = { value: V; label: string; lang?: string };

type Layout = "fill" | "fit";

const rootLayoutClass: Record<Layout, string> = {
  fill: "",
  fit: "self-start",
};

const trackLayoutClass: Record<Layout, string> = {
  fill: "grid auto-cols-fr grid-flow-col",
  fit: "flex",
};

const optionLayoutClass: Record<Layout, string> = {
  fill: "",
  fit: "px-4.5",
};

type SegmentedControlProps<V extends string> = {
  legend: string;
  hideLegend?: boolean;
  name: string;
  options: SegmentedOption<V>[];
  value: V;
  onChange: (value: V) => void;
  layout: Layout;
  className?: string;
};

export function SegmentedControl<V extends string>({
  legend,
  hideLegend = false,
  name,
  options,
  value,
  onChange,
  layout,
  className,
}: SegmentedControlProps<V>) {
  return (
    <fieldset className={cx("min-w-0", rootLayoutClass[layout], className)}>
      <legend className={hideLegend ? "sr-only" : "mb-2 text-15 font-semibold"}>{legend}</legend>
      <div className={cx("gap-1 rounded-control bg-track p-1", trackLayoutClass[layout])}>
        {options.map((option) => (
          <label
            key={option.value}
            lang={option.lang}
            className={cx(
              "relative flex h-10 cursor-pointer items-center justify-center rounded-segment bg-transparent text-14 font-semibold whitespace-nowrap text-ink",
              "has-checked:bg-ink has-checked:text-canvas",
              "has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink",
              optionLayoutClass[layout],
            )}
          >
            <input
              type="radio"
              className="sr-only"
              name={name}
              value={option.value}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
