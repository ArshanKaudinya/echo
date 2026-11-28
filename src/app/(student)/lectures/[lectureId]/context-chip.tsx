import { formatClock } from "@/app/_shared/format";
import type { LineRef } from "@/contracts/lines";
import { IconButton } from "@/components/ui/icon-button";
import { useMessages } from "@/i18n/i18n-provider";

export function ContextChip({ contextLine, onClear }: { contextLine: LineRef; onClear: () => void }) {
  const t = useMessages().ask;
  return (
    <span className="inline-flex h-8 items-center gap-1 rounded-pill bg-highlight pr-0.5 pl-3 text-13 font-semibold">
      {t.aboutLine(formatClock(contextLine.startMs))}
      <IconButton label={t.removeContext} size={28} shape="circle" onClick={onClear}>
        <span aria-hidden className="text-14">
          ✕
        </span>
      </IconButton>
    </span>
  );
}
