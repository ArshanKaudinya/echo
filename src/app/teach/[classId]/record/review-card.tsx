import { useEffect, useId, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Sheet } from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";
import { useMessages } from "@/i18n/i18n-provider";

type ReviewCardProps = {
  classroomLabel: string;
  classroomName: string;
  error: string | null;
  onShare: () => Promise<boolean>;
  onSaveDraft: () => void;
  onDiscard: () => Promise<boolean>;
};

export function ReviewCard({ classroomLabel, classroomName, error, onShare, onSaveDraft, onDiscard }: ReviewCardProps) {
  const { record: copy } = useMessages();
  const showToast = useToast();
  const titleId = useId();
  const confirmTitleId = useId();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);
  const [isSharing, startSharing] = useTransition();
  const [isDiscarding, startDiscarding] = useTransition();
  const isBusy = isSharing || isDiscarding;

  useEffect(() => titleRef.current?.focus(), []);

  function share() {
    startSharing(async () => {
      if (await onShare()) showToast(copy.sharedToast(classroomName));
    });
  }

  function discard() {
    setConfirmingDiscard(false);
    startDiscarding(async () => {
      if (await onDiscard()) showToast(copy.discardedToast);
    });
  }

  return (
    <Card padding={18} aria-labelledby={titleId} role="region" className="flex flex-col gap-3">
      <h2 id={titleId} ref={titleRef} tabIndex={-1} className="text-17 font-semibold">
        {copy.reviewTitle}
      </h2>
      <p className="text-15 leading-normal text-ink-soft">{copy.reviewBody(classroomLabel)}</p>
      {error && (
        <p role="alert" className="text-15 text-danger">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" size={44} pending={isSharing} disabled={isBusy} onClick={share}>
          {copy.shareWith(classroomName)}
        </Button>
        <Button variant="outline" size={44} disabled={isBusy} onClick={onSaveDraft}>
          {copy.saveDraft}
        </Button>
        <Button variant="danger" size={44} pending={isDiscarding} disabled={isBusy} onClick={() => setConfirmingDiscard(true)}>
          {copy.discard}
        </Button>
      </div>
      <Sheet
        open={confirmingDiscard}
        onOpenChange={setConfirmingDiscard}
        labelledBy={confirmTitleId}
        maxHeight="80vh"
        closeLabel={copy.close}
      >
        <div className="flex flex-col gap-4 px-5 pt-2 pb-6">
          <h2 id={confirmTitleId} className="font-serif text-20 font-semibold">
            {copy.discardTitle}
          </h2>
          <p className="text-15 leading-normal text-ink-soft">{copy.discardBody}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" size={48} onClick={discard}>
              {copy.discardConfirm}
            </Button>
            <Button variant="outline" size={48} onClick={() => setConfirmingDiscard(false)}>
              {copy.discardCancel}
            </Button>
          </div>
        </div>
      </Sheet>
    </Card>
  );
}
