import { Button } from "@/components/ui/button";
import { useMessages } from "@/i18n/i18n-provider";
import type { Messages } from "@/i18n/messages";
import type { RecordingState } from "./recording-state";

type RecordHintProps = {
  state: RecordingState;
  quiet: boolean;
  unsentParts: number;
  uploadsPaused: boolean;
  canFinishWithoutMissing: boolean;
  onFinishWithoutMissing: () => void;
  onRetryEnd: () => void;
};

function hintOf(state: RecordingState, quiet: boolean, copy: Messages["record"]): string {
  switch (state.phase) {
    case "idle":
      return copy.hintIdle;
    case "recording":
      return quiet ? copy.hintQuiet : copy.hintRecording;
    case "processing":
      return copy.hintProcessing;
    case "review":
      return copy.hintReview;
    case "done":
      return copy.hintDone;
  }
}

function problemOf(state: RecordingState, copy: Messages["record"]): string | null {
  switch (state.phase) {
    case "idle":
      return state.error;
    case "processing":
      if (state.error) return state.error;
      if (state.interruption === "microphone_ended") return copy.interruptedByMicrophone;
      if (state.interruption === "recorder_failed") return copy.interruptedByRecorder;
      return null;
    case "recording":
    case "review":
    case "done":
      return null;
  }
}

/** One status line that stays mounted, so screen readers hear each change, with the problem and recovery buttons under it. */
export function RecordHint({
  state,
  quiet,
  unsentParts,
  uploadsPaused,
  canFinishWithoutMissing,
  onFinishWithoutMissing,
  onRetryEnd,
}: RecordHintProps) {
  const { record: copy } = useMessages();
  const isProcessing = state.phase === "processing";
  const problem = problemOf(state, copy);

  return (
    <>
      <p role="status" className="text-15 text-ink-soft">
        {hintOf(state, quiet, copy)}
        {isProcessing && unsentParts > 0 && (
          <>
            <br />
            {copy.partsSending(unsentParts)}
          </>
        )}
      </p>
      {problem && (
        <p role="alert" className="text-15 text-danger">
          {problem}
        </p>
      )}
      {uploadsPaused && (
        <p role="alert" className="text-15 text-danger">
          {copy.uploadsPaused}
        </p>
      )}
      {canFinishWithoutMissing && (
        <Button variant="quiet" size={36} onClick={onFinishWithoutMissing}>
          {copy.finishWithoutMissing}
        </Button>
      )}
      {isProcessing && state.error && (
        <Button variant="outline" size={36} onClick={onRetryEnd}>
          {copy.tryAgain}
        </Button>
      )}
    </>
  );
}
