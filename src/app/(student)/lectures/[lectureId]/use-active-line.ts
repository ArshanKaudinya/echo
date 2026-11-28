import { useEffect, type RefObject } from "react";
import type { TranscriptLine } from "@/contracts/lines";
import { activeLineIndex } from "./active-line";
import type { PositionStore } from "./player-types";

const ACTIVE_LINE_FROM_TOP = 0.3;

/**
 * Marks the row of the line at the playback position with `data-active` and `aria-current`, and scrolls it to about
 * 30% from the top of `scrollContainer`. Works on the DOM directly so playback never re-renders the transcript.
 * Rows are the elements with `data-line-id`, in the same order as `lines`.
 */
export function useActiveLine(
  scrollContainer: RefObject<HTMLElement | null>,
  lines: readonly TranscriptLine[],
  position: PositionStore,
): void {
  useEffect(() => {
    const container = scrollContainer.current;
    if (!container) return;
    const rows = Array.from(container.querySelectorAll<HTMLElement>("[data-line-id]"));
    const lineStarts = lines.map((line) => line.startMs);
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let activeRow: HTMLElement | null = null;
    let hasScrolled = false;

    const scrollToRow = (row: HTMLElement) => {
      const rowOffset = row.getBoundingClientRect().top - container.getBoundingClientRect().top;
      container.scrollTo({
        top: container.scrollTop + rowOffset - container.clientHeight * ACTIVE_LINE_FROM_TOP,
        behavior: hasScrolled && !reducedMotion.matches ? "smooth" : "instant",
      });
      hasScrolled = true;
    };

    const markActiveLine = () => {
      const index = activeLineIndex(lineStarts, position.getPositionMs());
      const row = index === null ? null : (rows[index] ?? null);
      if (row === activeRow) return;
      activeRow?.removeAttribute("data-active");
      activeRow?.removeAttribute("aria-current");
      row?.setAttribute("data-active", "");
      row?.setAttribute("aria-current", "true");
      activeRow = row;
      if (row) scrollToRow(row);
    };

    markActiveLine();
    const unsubscribe = position.subscribe(markActiveLine);
    return () => {
      unsubscribe();
      activeRow?.removeAttribute("data-active");
      activeRow?.removeAttribute("aria-current");
    };
  }, [scrollContainer, lines, position]);
}
