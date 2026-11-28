import { useEffect, useId, useRef } from "react";
import { SectionLabel } from "@/components/ui/section-label";
import type { TranscriptLine } from "@/contracts/lines";
import { useMessages } from "@/i18n/i18n-provider";
import { formatClock } from "@/app/_shared/format";

export function LiveTranscript({ lines, followNewest }: { lines: readonly TranscriptLine[]; followNewest: boolean }) {
  const { record: copy } = useMessages();
  const headingId = useId();
  const listRef = useRef<HTMLOListElement>(null);

  useEffect(() => {
    if (!followNewest) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    listRef.current?.lastElementChild?.scrollIntoView({ block: "nearest", behavior: reduceMotion ? "auto" : "smooth" });
  }, [followNewest, lines.length]);

  return (
    <section aria-labelledby={headingId} className="overflow-hidden rounded-card border border-paper-edge bg-paper">
      <SectionLabel id={headingId} level={2} className="border-b border-paper-edge px-4 py-3">
        {copy.liveTranscript}
      </SectionLabel>
      <div className="relative pt-1.5 pb-2.5">
        <span aria-hidden="true" className="absolute inset-y-0 left-13 w-px bg-margin" />
        <ol ref={listRef} className="relative">
          {lines.map((line) => (
            <li key={line.id} className="grid grid-cols-[52px_1fr] border-b border-rule py-1.5 text-16 leading-normal">
              <span className="text-center font-mono text-11 leading-6 font-medium text-ink-faint">
                {formatClock(line.startMs)}
              </span>
              <span className="pr-4 pl-3.5">{line.text}</span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
