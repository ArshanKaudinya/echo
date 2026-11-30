import { cx } from "@/components/ui/cx";
import { look, type DoubtCardVariant } from "./doubt-card-look";

type PlayLineButtonProps = { variant: DoubtCardVariant; label: string; meta: string; onClick: () => void };

export function PlayLineButton({ variant, label, meta, onClick }: PlayLineButtonProps) {
  const styles = look[variant];
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx("flex items-center border border-control-edge bg-surface text-left", styles.hear)}
    >
      <span aria-hidden="true" className={cx("grid shrink-0 place-items-center rounded-pill bg-ink", styles.hearCircle)}>
        <span className={cx("ml-0.75 size-0 border-y-transparent border-l-paper", styles.hearTriangle)} />
      </span>
      <span className="flex flex-col">
        <span className={cx("font-semibold", styles.hearLabel)}>{label}</span>
        <span className="text-13 text-ink-soft">{meta}</span>
      </span>
    </button>
  );
}
