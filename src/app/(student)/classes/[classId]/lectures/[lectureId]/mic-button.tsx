import { cx } from "@/components/ui/cx";
import { useMessages } from "@/i18n/i18n-provider";
import type { AskFormShape } from "./ask-form";

const shapeRadiusClass: Record<AskFormShape, string> = {
  bar: "rounded-menu",
  panel: "rounded-control",
};

export function MicButton({
  listening,
  disabled,
  shape,
  speakLabel,
  onToggle,
}: {
  listening: boolean;
  disabled: boolean;
  shape: AskFormShape;
  /** The idle button's name when it isn't for a doubt */
  speakLabel?: string;
  onToggle: () => void;
}) {
  const t = useMessages().ask;
  return (
    <button
      type="button"
      aria-label={listening ? t.stop : (speakLabel ?? t.speak)}
      aria-pressed={listening}
      disabled={disabled}
      onClick={onToggle}
      className={cx(
        "flex size-12 shrink-0 items-center justify-center disabled:opacity-50",
        shapeRadiusClass[shape],
        listening ? "bg-record" : "bg-ink hover:not-disabled:bg-ink-hover",
      )}
    >
      <span aria-hidden className="flex flex-col items-center gap-px">
        <span className="h-3.75 w-2.5 rounded-pill bg-paper" />
        <span className="h-1.5 w-3.5 rounded-b-pill border-2 border-t-0 border-paper" />
        <span className="h-0.75 w-0.5 bg-paper" />
      </span>
    </button>
  );
}
