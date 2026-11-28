import { useEffect, type RefObject } from "react";
import type { TranscriptLine } from "@/contracts/lines";
import { activeLineIndex } from "./active-line";
import type { PositionStore } from "./player-types";

const ACTIVE_LINE_FROM_TOP = 0.3;
const READING_HOLD_MS = 4_000;
const SCROLL_KEYS = new Set(["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End"]);

/**
 * Marks the row of the line at the playback position with `data-active` and `aria-current`, and scrolls it to about
 * 30% from the top of `scrollContainer`. Works on the DOM directly so playback never re-renders the transcript.
 * While the student scrolls the transcript themselves, and for a few seconds after, it stops following; a tap inside resumes it.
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
    let followPausedUntil = 0;

    const pauseFollowing = () => {
      followPausedUntil = Date.now() + READING_HOLD_MS;
    };
    const pauseOnScrollKey = (event: KeyboardEvent) => {
      if (SCROLL_KEYS.has(event.key)) pauseFollowing();
    };
    const resumeFollowing = () => {
      followPausedUntil = 0;
    };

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
      if (row && Date.now() >= followPausedUntil) scrollToRow(row);
    };

    markActiveLine();
    const unsubscribe = position.subscribe(markActiveLine);
    container.addEventListener("wheel", pauseFollowing, { passive: true });
    container.addEventListener("touchmove", pauseFollowing, { passive: true });
    container.addEventListener("keydown", pauseOnScrollKey);
    container.addEventListener("click", resumeFollowing);
    return () => {
      unsubscribe();
      container.removeEventListener("wheel", pauseFollowing);
      container.removeEventListener("touchmove", pauseFollowing);
      container.removeEventListener("keydown", pauseOnScrollKey);
      container.removeEventListener("click", resumeFollowing);
      activeRow?.removeAttribute("data-active");
      activeRow?.removeAttribute("aria-current");
    };
  }, [scrollContainer, lines, position]);
}
