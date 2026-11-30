import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import type { LectureCoverage } from "@/contracts/teacher";
import { useMessages } from "@/i18n/i18n-provider";
import { ConfirmSheet } from "./confirm-sheet";
import { recordingGaps } from "./recording-gaps";
import type { DeviceParts } from "./upload-queue";

type CoverageSummaryProps = {
  coverage: LectureCoverage;
  device: DeviceParts;
  onRetryCaptions: () => Promise<boolean>;
  onRetryRefused: () => void;
  onLeaveOutRefused: () => Promise<void>;
};

/** What the server holds of the recording, then what is still only on this device. */
export function CoverageSummary({ coverage, device, onRetryCaptions, onRetryRefused, onLeaveOutRefused }: CoverageSummaryProps) {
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
        <li>{copy.partsReceived(coverage.receivedParts, coverage.expectedParts ?? coverage.receivedParts)}</li>
        {recordingGaps(coverage, copy).map((gap) => (
          <li key={gap}>{gap}</li>
        ))}
        {coverage.silentParts > 0 && <li className="text-ink-soft">{copy.partsSilent(coverage.silentParts)}</li>}
        {device.sending > 0 && <li className="text-ink-soft">{copy.partsSending(device.sending)}</li>}
      </ul>
      {coverage.failedParts > 0 && (
        <Button variant="quiet" size={44} pending={isRetryingCaptions} className="self-start" onClick={retryCaptions}>
          {copy.retryCaptions}
        </Button>
      )}
      {device.refused && (
        <div className="flex flex-col gap-2">
          <p className="text-15 text-danger">{copy.partsRefused(device.refused.count, device.refused.reason)}</p>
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
            title={copy.leaveOutTitle(device.refused.count)}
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
