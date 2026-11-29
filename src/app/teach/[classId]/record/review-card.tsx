import { useEffect, useId, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useToast } from "@/components/ui/toast";
import { useMessages } from "@/i18n/i18n-provider";
import { ConfirmSheet } from "./confirm-sheet";
import { CoverageSummary } from "./coverage-summary";
import { formatTimeRanges, hasGaps, type RecordingCoverage } from "./recording-coverage";

export type ReviewActions = {
  share: () => Promise<boolean>;
  saveDraft: () => void;
  discard: () => Promise<boolean>;
  retryCaptions: () => Promise<boolean>;
  retryRefusedParts: () => void;
  leaveOutRefusedParts: () => Promise<void>;
};

type ReviewCardProps = {
  classroomLabel: string;
  classroomName: string;
  coverage: RecordingCoverage;
  error: string | null;
  actions: ReviewActions;
};

type Confirming = "share_with_gaps" | "discard" | null;

export function ReviewCard({ classroomLabel, classroomName, coverage, error, actions }: ReviewCardProps) {
  const { record: copy } = useMessages();
  const showToast = useToast();
  const titleId = useId();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [confirming, setConfirming] = useState<Confirming>(null);
  const [isSharing, startSharing] = useTransition();
  const [isDiscarding, startDiscarding] = useTransition();
  const isBusy = isSharing || isDiscarding;
  const isEmpty = coverage.received === 0 && coverage.sending === 0;

  useEffect(() => titleRef.current?.focus(), []);

  function share() {
    setConfirming(null);
    startSharing(async () => {
      if (await actions.share()) showToast(copy.sharedToast(classroomName));
    });
  }

  function discard() {
    setConfirming(null);
    startDiscarding(async () => {
      if (await actions.discard()) showToast(copy.discardedToast);
    });
  }

  return (
    <Card padding={18} aria-labelledby={titleId} role="region" className="flex flex-col gap-3">
      <h2 id={titleId} ref={titleRef} tabIndex={-1} className="text-17 font-semibold">
        {copy.reviewTitle}
      </h2>
      <p className="text-15 leading-normal text-ink-soft">{isEmpty ? copy.emptyBody : copy.reviewBody(classroomLabel)}</p>
      <CoverageSummary
        coverage={coverage}
        onRetryCaptions={actions.retryCaptions}
        onRetryRefused={actions.retryRefusedParts}
        onLeaveOutRefused={actions.leaveOutRefusedParts}
      />
      {error && (
        <p role="alert" className="text-15 text-danger">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {!isEmpty && (
          <>
            <Button
              variant="primary"
              size={44}
              pending={isSharing}
              disabled={isBusy || coverage.sending > 0}
              onClick={hasGaps(coverage) ? () => setConfirming("share_with_gaps") : share}
            >
              {copy.shareWith(classroomName)}
            </Button>
            <Button variant="outline" size={44} disabled={isBusy} onClick={actions.saveDraft}>
              {copy.saveDraft}
            </Button>
          </>
        )}
        <Button variant="danger" size={44} pending={isDiscarding} disabled={isBusy} onClick={() => setConfirming("discard")}>
          {copy.discard}
        </Button>
      </div>
      <ConfirmSheet
        open={confirming === "share_with_gaps"}
        title={copy.shareGapsTitle}
        confirmLabel={copy.shareGapsConfirm}
        cancelLabel={copy.shareGapsCancel}
        onConfirm={share}
        onCancel={() => setConfirming(null)}
      >
        <p>{copy.shareGapsReceived(coverage.received, coverage.recorded)}</p>
        {coverage.missing.length > 0 && <p>{copy.missingRanges(formatTimeRanges(coverage.missing))}</p>}
        {coverage.captioned < coverage.received && <p>{copy.shareGapsUncaptioned(coverage.received - coverage.captioned)}</p>}
        {coverage.refused && <p>{copy.shareGapsDeletesRefused}</p>}
      </ConfirmSheet>
      <ConfirmSheet
        open={confirming === "discard"}
        title={copy.discardTitle}
        confirmLabel={copy.discardConfirm}
        cancelLabel={copy.discardCancel}
        onConfirm={discard}
        onCancel={() => setConfirming(null)}
      >
        <p>{copy.discardBody}</p>
      </ConfirmSheet>
    </Card>
  );
}
