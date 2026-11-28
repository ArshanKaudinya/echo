import type { CSSProperties } from "react";
import { formatClock } from "@/app/_shared/format";
import type { TeacherLine } from "@/contracts/teacher";
import { cx } from "@/components/ui/cx";
import { EmptyHint } from "@/components/ui/empty-hint";
import type { Messages } from "@/i18n/messages";
import { ScrollToLine } from "./scroll-to-line";

const LINES_PER_CHUNK = 25;
const STRONG_HIGHLIGHT_ASKS = 5;
const SOFT_HIGHLIGHT_ASKS = 2;

const offscreenChunkStyle: CSSProperties = { contentVisibility: "auto", containIntrinsicSize: "auto 40rem" };

function lineElementId(lineId: string): string {
  return `line-${lineId}`;
}

function highlightClass(askCount: number): string | undefined {
  if (askCount >= STRONG_HIGHLIGHT_ASKS) return "bg-highlight";
  if (askCount >= SOFT_HIGHLIGHT_ASKS) return "bg-highlight-soft";
  return undefined;
}

function chunk<T>(items: readonly T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, index) =>
    items.slice(index * size, (index + 1) * size),
  );
}

export function TeacherTranscript({
  lines,
  focusedLineId,
  t,
}: {
  lines: TeacherLine[];
  focusedLineId: string | null;
  t: Messages["teacher"];
}) {
  if (lines.length === 0) return <EmptyHint>{t.noTranscript}</EmptyHint>;

  const focusedLine = lines.find((line) => line.id === focusedLineId);
  return (
    <section
      aria-label={t.transcript}
      className="overflow-hidden rounded-card border border-paper-edge bg-paper"
    >
      <div className="bg-[linear-gradient(to_right,transparent_64px,var(--color-margin)_64px,var(--color-margin)_65px,transparent_65px)] pt-1 pb-2">
        {chunk(lines, LINES_PER_CHUNK).map((chunkLines) => (
          <div key={chunkLines[0]?.id} style={offscreenChunkStyle}>
            {chunkLines.map((line) => (
              <div
                key={line.id}
                id={lineElementId(line.id)}
                aria-current={line === focusedLine || undefined}
                tabIndex={line === focusedLine ? -1 : undefined}
                className={cx(
                  "grid grid-cols-[64px_minmax(0,1fr)_auto] items-baseline border-b border-rule py-2.25",
                  line === focusedLine && "bg-surface",
                )}
              >
                <span className="text-center font-mono text-11 font-medium text-ink-faint">
                  {formatClock(line.startMs)}
                </span>
                <p className="px-3.5 text-16 leading-6.25 text-transcript-ink">
                  <span className={cx("box-decoration-clone px-0.5 py-0.5", highlightClass(line.askCount))}>
                    {line.text}
                  </span>
                </p>
                <span className="px-4 text-13 font-semibold whitespace-nowrap text-ink-soft">
                  {line.askCount > 0 && t.lineDoubts(line.askCount)}
                </span>
              </div>
            ))}
          </div>
        ))}
      </div>
      {focusedLine && <ScrollToLine elementId={lineElementId(focusedLine.id)} />}
    </section>
  );
}
