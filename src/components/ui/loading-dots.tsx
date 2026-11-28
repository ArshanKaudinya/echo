import { cx } from "./cx";

const DOT_DELAYS_MS = [0, 150, 300];

/** Three pulsing dots in the current text colour, hidden from assistive technology. */
export function PulseDots() {
  return (
    <span aria-hidden="true" className="inline-flex items-center gap-1">
      {DOT_DELAYS_MS.map((delay) => (
        <span
          key={delay}
          className="size-1.75 rounded-pill bg-current animate-pulse-dot motion-reduce:animate-none"
          style={{ animationDelay: `${delay}ms` }}
        />
      ))}
    </span>
  );
}

export function LoadingDots({ label, className }: { label: string; className?: string }) {
  return (
    <span role="status" className={cx("inline-flex text-ink", className)}>
      <PulseDots />
      <span className="sr-only">{label}</span>
    </span>
  );
}
