import type { ReactNode } from "react";
import { cx } from "@/components/ui/cx";
import { useMessages } from "@/i18n/i18n-provider";
import { formatClock } from "@/app/_shared/format";
import type { RecordingPhase } from "./recording-state";

type RecordCardProps = {
  phase: RecordingPhase;
  starting: boolean;
  elapsedMs: number;
  onStop: () => void;
  children: ReactNode;
};

/** The big record button sits inside the topic form: while nothing is recording it submits it, so the topic is checked first. */
export function RecordCard({ phase, starting, elapsedMs, onStop, children }: RecordCardProps) {
  const { record: copy } = useMessages();
  const isRecording = phase === "recording";
  const canStart = (phase === "idle" || phase === "done") && !starting;
  const isWaiting = phase === "processing" || phase === "review";

  return (
    <div className="flex flex-col items-center gap-3.5 rounded-record border border-line bg-surface px-5 py-7 text-center">
      <button
        type={isRecording ? "button" : "submit"}
        onClick={isRecording ? onStop : undefined}
        disabled={!isRecording && !canStart}
        aria-busy={starting || undefined}
        aria-label={isRecording ? copy.stopRecording : copy.startRecording}
        className="grid size-24 place-items-center rounded-pill border-3 border-ink bg-surface aria-busy:cursor-progress"
      >
        <span
          aria-hidden="true"
          className={cx(
            "size-16 transition-transform duration-200 motion-reduce:transition-none",
            isRecording ? "scale-50 rounded-control" : "rounded-pill",
            isWaiting ? "bg-disabled" : "bg-record",
          )}
        />
      </button>
      <p className="font-mono text-30 font-medium tabular-nums">{formatClock(elapsedMs)}</p>
      {children}
    </div>
  );
}
