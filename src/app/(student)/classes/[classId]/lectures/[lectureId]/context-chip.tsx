import { formatClock } from "@/app/_shared/format";
import type { LineRef } from "@/contracts/lines";
import { useMessages } from "@/i18n/i18n-provider";

export function ContextChip({ contextLine, onClear }: { contextLine: LineRef; onClear: () => void }) {
  const t = useMessages().ask;
  return (
    <span className="inline-flex h-8 items-center gap-1 rounded-pill bg-highlight pr-1.5 pl-3 text-13 font-semibold">
      {t.aboutLine(formatClock(contextLine.startMs))}
      <button
        type="button"
        aria-label={t.removeContext}
        onClick={onClear}
        className="relative grid size-6 shrink-0 place-items-center rounded-pill text-14 before:absolute before:-inset-2.5"
      >
        <span aria-hidden="true">✕</span>
      </button>
    </span>
  );
}
