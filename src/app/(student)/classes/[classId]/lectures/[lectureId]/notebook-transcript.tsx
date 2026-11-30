"use client";

import { Fragment, memo, useRef, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import type { TextSize } from "@/contracts/enums";
import type { TranscriptLine } from "@/contracts/lines";
import { formatClock } from "@/app/_shared/format";
import { cx } from "@/components/ui/cx";
import { useMessages } from "@/i18n/i18n-provider";
import { LineActionRow, lineActionData } from "./line-action-row";
import type { PositionStore } from "./player-types";
import { useActiveLine } from "./use-active-line";

const LINES_PER_CHUNK = 25;
const chunkStyle = { contentVisibility: "auto", containIntrinsicSize: "auto 40rem" } satisfies CSSProperties;

const textSizeClass: Record<TextSize, string> = {
  S: "text-15 [--line-height:36px]",
  M: "text-17 [--line-height:40px]",
  L: "text-19 [--line-height:46px]",
};

const notebookClass = cx(
  "min-h-full pt-2 pb-12 [--margin:52px] lg:[--margin:72px]",
  "bg-[linear-gradient(to_right,transparent_var(--margin),var(--color-margin)_var(--margin),var(--color-margin)_calc(var(--margin)+1px),transparent_calc(var(--margin)+1px)),linear-gradient(to_bottom,transparent_calc(var(--line-height)-1px),var(--color-rule)_calc(var(--line-height)-1px))]",
  "bg-size-[100%_100%,100%_var(--line-height)] bg-position-[0_0,0_8px]",
);

type NotebookTranscriptProps = {
  lines: readonly TranscriptLine[];
  askCounts: Readonly<Record<string, number>>;
  textSize: TextSize;
  position: PositionStore;
  focusedLineId: string | null;
  onLineTap: (lineId: string) => void;
  onPlayFrom: (lineId: string) => void;
  onAskAbout: (lineId: string) => void;
  /** Shown above the first line, e.g. the first-open hint */
  beforeLines?: ReactNode;
  /** Shown below the last line, e.g. the practice question */
  afterLines?: ReactNode;
};

export function NotebookTranscript({
  lines,
  askCounts,
  textSize,
  position,
  focusedLineId,
  onLineTap,
  onPlayFrom,
  onAskAbout,
  beforeLines,
  afterLines,
}: NotebookTranscriptProps) {
  const { transcript: t } = useMessages();
  const scrollContainer = useRef<HTMLElement>(null);
  useActiveLine(scrollContainer, lines, position);

  function handleClick(event: MouseEvent<HTMLElement>) {
    const button = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-line-action]") : null;
    const action = button?.dataset.lineAction;
    if (action === "tap") {
      const lineId = button?.closest<HTMLElement>("[data-line-id]")?.dataset.lineId;
      if (lineId) onLineTap(lineId);
    } else if (focusedLineId && action === "play") {
      onPlayFrom(focusedLineId);
    } else if (focusedLineId && action === "ask") {
      onAskAbout(focusedLineId);
    }
  }

  const focusedIndex = lines.findIndex((line) => line.id === focusedLineId);
  const chunkStarts = Array.from({ length: Math.ceil(lines.length / LINES_PER_CHUNK) }, (_, i) => i * LINES_PER_CHUNK);

  return (
    <section
      ref={scrollContainer}
      aria-label={t.transcript}
      onClick={handleClick}
      className="relative flex-1 overflow-y-auto bg-paper"
    >
      {beforeLines}
      <div className={cx(notebookClass, textSizeClass[textSize])}>
        {chunkStarts.map((start) => {
          const end = start + LINES_PER_CHUNK;
          const holdsFocus = focusedIndex >= start && focusedIndex < end;
          return (
            <TranscriptChunk
              key={start}
              lines={lines}
              start={start}
              end={end}
              focusedLineId={holdsFocus ? focusedLineId : null}
              focusedAskCount={holdsFocus && focusedLineId ? (askCounts[focusedLineId] ?? 0) : 0}
            />
          );
        })}
      </div>
      {afterLines}
    </section>
  );
}

type TranscriptChunkProps = {
  lines: readonly TranscriptLine[];
  start: number;
  end: number;
  focusedLineId: string | null;
  focusedAskCount: number;
};

const TranscriptChunk = memo(function TranscriptChunk({
  lines,
  start,
  end,
  focusedLineId,
  focusedAskCount,
}: TranscriptChunkProps) {
  const { transcript: t } = useMessages();
  return (
    <div style={chunkStyle}>
      {lines.slice(start, end).map((line) => {
        const clock = formatClock(line.startMs);
        return (
          <Fragment key={line.id}>
            <div data-line-id={line.id} className="group grid grid-cols-[var(--margin)_minmax(0,720px)]">
              <button
                type="button"
                {...lineActionData("tap")}
                tabIndex={-1}
                aria-label={t.jumpTo(clock)}
                className="self-start text-center font-mono text-11 leading-(--line-height) font-medium text-ink-faint group-data-active:font-semibold group-data-active:text-ink"
              >
                {clock}
              </button>
              <button
                type="button"
                {...lineActionData("tap")}
                className="w-full pr-5 pl-3.5 text-left leading-(--line-height) font-normal text-transcript-ink"
              >
                <span className="box-decoration-clone px-0.5 py-0.75 group-data-active:bg-highlight">{line.text}</span>
              </button>
            </div>
            {line.id === focusedLineId && <LineActionRow askCount={focusedAskCount} />}
          </Fragment>
        );
      })}
    </div>
  );
});
