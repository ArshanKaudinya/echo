import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { cx } from "@/components/ui/cx";
import { IconButton } from "@/components/ui/icon-button";
import { useMessages } from "@/i18n/i18n-provider";
import type { LecturePlayer, PlayerState } from "./player-types";
import { formatClock } from "@/app/_shared/format";
import { toMinutesSeconds } from "./playback-time";

const barButtonClass =
  "relative h-8 shrink-0 rounded-small border border-control-edge bg-surface px-2 text-ink hover:bg-canvas before:absolute before:inset-x-0 before:-inset-y-1.5";

/** The seek input reaches half its 24px thumb past each end of the track, so the thumb's centre lands where the student taps. */
const seekInputClass = cx(
  "absolute -inset-x-3 top-1/2 h-tap -translate-y-1/2 cursor-pointer appearance-none opacity-0",
  "[&::-webkit-slider-thumb]:h-tap [&::-webkit-slider-thumb]:w-6 [&::-webkit-slider-thumb]:appearance-none",
  "[&::-moz-range-thumb]:h-tap [&::-moz-range-thumb]:w-6 [&::-moz-range-thumb]:border-0",
);

function playedPercent(positionMs: number, durationMs: number): string {
  if (durationMs <= 0) return "0%";
  return `${(Math.min(Math.max(positionMs / durationMs, 0), 1) * 100).toFixed(2)}%`;
}

function PlayButtonIcon({ playing, audio }: Pick<PlayerState, "playing" | "audio">) {
  if (audio === "failed") {
    return (
      <span aria-hidden className="text-22 leading-none text-paper">
        ↻
      </span>
    );
  }
  if (playing) {
    return (
      <span aria-hidden className="flex gap-1">
        <span className="h-3.5 w-1 bg-paper" />
        <span className="h-3.5 w-1 bg-paper" />
      </span>
    );
  }
  return <span aria-hidden className="ml-1 size-0 border-y-8 border-l-13 border-y-transparent border-l-paper" />;
}

export function PlayerBar({ player }: { player: LecturePlayer }) {
  const { state, position, controls } = player;
  const m = useMessages().player;
  const failed = state.audio === "failed";
  const buffering = state.audio === "buffering";
  const readSecond = () => Math.floor(position.getPositionMs() / 1000);
  const second = useSyncExternalStore(position.subscribe, readSecond, readSecond);
  const durationSeconds = Math.floor(state.durationMs / 1000);
  const shownSecond = Math.min(second, durationSeconds);

  const seekRef = useRef<HTMLDivElement>(null);
  const [initialPlayed] = useState(() => playedPercent(position.getPositionMs(), state.durationMs));
  useEffect(() => {
    const paintPlayed = () =>
      seekRef.current?.style.setProperty("--played", playedPercent(position.getPositionMs(), state.durationMs));
    paintPlayed();
    return position.subscribe(paintPlayed);
  }, [position, state.durationMs]);

  return (
    <div className="flex shrink-0 items-center gap-3 border-t border-line bg-surface px-4 py-2.5">
      <IconButton
        label={failed ? m.retryLoad : state.playing ? m.pause : m.play}
        variant="primary"
        size={44}
        shape="circle"
        aria-busy={buffering || undefined}
        onClick={controls.toggle}
      >
        <PlayButtonIcon playing={state.playing} audio={state.audio} />
        {buffering && (
          <span
            aria-hidden
            className="pointer-events-none absolute -inset-1 rounded-pill border-2 border-ink-faint motion-safe:animate-spin motion-safe:border-t-transparent"
          />
        )}
      </IconButton>
      <button type="button" aria-label={m.back10Label} className={cx(barButtonClass, "font-mono text-12 font-semibold")} onClick={controls.skipBack}>
        {m.back10}
      </button>
      <span className="shrink-0 font-mono text-12 font-medium text-ink-soft">{formatClock(shownSecond * 1000)}</span>
      <div
        ref={seekRef}
        style={{ "--played": initialPlayed } as CSSProperties}
        className="relative flex h-6 min-w-10 flex-1 items-center rounded-bar has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink"
      >
        <div className="h-1.5 w-full overflow-hidden rounded-bar bg-progress-track">
          <div className="h-full w-(--played) rounded-bar bg-ink" />
        </div>
        <input
          type="range"
          aria-label={m.seekLabel}
          aria-valuetext={m.seekValueText(toMinutesSeconds(shownSecond * 1000), toMinutesSeconds(state.durationMs))}
          min={0}
          max={durationSeconds}
          step={1}
          value={shownSecond}
          onChange={(event) => controls.seek(event.currentTarget.valueAsNumber * 1000)}
          className={seekInputClass}
        />
      </div>
      <span className="shrink-0 font-mono text-12 font-medium text-ink-soft">{formatClock(state.durationMs)}</span>
      <button type="button" aria-label={m.speedLabel(state.speed)} className={cx(barButtonClass, "min-w-11 text-13 font-semibold")} onClick={controls.cycleSpeed}>
        {m.speed(state.speed)}
      </button>
      <span className="hidden whitespace-nowrap font-mono text-12 text-ink-faint lg:inline">
        {state.playing ? m.spaceToPause : m.spaceToPlay}
      </span>
    </div>
  );
}
