import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { useMessages } from "@/i18n/i18n-provider";
import { ConfirmSheet } from "./confirm-sheet";
import { formatTimeRanges, type RecordingCoverage } from "./recording-coverage";

type CoverageSummaryProps = {
  coverage: RecordingCoverage;
  onRetryCaptions: () => Promise<boolean>;
  onRetryRefused: () => void;
  onLeaveOutRefused: () => Promise<void>;
};

export function CoverageSummary({ coverage, onRetryCaptions, onRetryRefused, onLeaveOutRefused }: CoverageSummaryProps) {
  const { record: copy } = useMessages();
  const [confirmingLeaveOut, setConfirmingLeaveOut] = useState(false);
  const [isRetryingCaptions, startRetryingCaptions] = useTransition();
  const [isLeavingOut, startLeavingOut] = useTransition();

  function retryCaptions() {
    startRetryingCaptions(async () => {
      await onRetryCaptions();
    });
  }

  function leaveOut() {
    setConfirmingLeaveOut(false);
    startLeavingOut(onLeaveOutRefused);
  }

  return (
    <div className="flex flex-col gap-2">
      <ul className="flex flex-col gap-0.5 text-15">
        <li>{copy.partsReceived(coverage.received, coverage.recorded)}</li>
        <li>{copy.partsCaptioned(coverage.captioned, coverage.recorded)}</li>
        {coverage.missing.length > 0 && <li>{copy.missingRanges(formatTimeRanges(coverage.missing))}</li>}
        {coverage.sending > 0 && <li className="text-ink-soft">{copy.partsSending(coverage.sending)}</li>}
      </ul>
      {coverage.captioned < coverage.received && (
        <Button variant="quiet" size={44} pending={isRetryingCaptions} className="self-start" onClick={retryCaptions}>
          {copy.retryCaptions}
        </Button>
      )}
      {coverage.refused && (
        <div className="flex flex-col gap-2">
          <p className="text-15 text-danger">{copy.partsRefused(coverage.refused.count, coverage.refused.reason)}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="quiet" size={44} disabled={isLeavingOut} onClick={onRetryRefused}>
              {copy.retryRefused}
            </Button>
            <Button variant="danger" size={44} pending={isLeavingOut} onClick={() => setConfirmingLeaveOut(true)}>
              {copy.leaveOutRefused}
            </Button>
          </div>
          <ConfirmSheet
            open={confirmingLeaveOut}
            title={copy.leaveOutTitle(coverage.refused.count)}
            confirmLabel={copy.leaveOutConfirm}
            cancelLabel={copy.leaveOutCancel}
            onConfirm={leaveOut}
            onCancel={() => setConfirmingLeaveOut(false)}
          >
            <p>{copy.leaveOutBody}</p>
          </ConfirmSheet>
        </div>
      )}
    </div>
  );
}
