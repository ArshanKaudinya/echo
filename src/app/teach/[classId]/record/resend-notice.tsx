import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useMessages } from "@/i18n/i18n-provider";
import type { Messages } from "@/i18n/messages";
import { ConfirmSheet } from "./confirm-sheet";
import { isSettled } from "./upload-queue";
import type { Resend } from "./use-resends";

type ResendNoticeProps = {
  resend: Resend;
  lectureHref: string;
  onRetryRefused: () => void;
  onLeaveOutRefused: () => Promise<void>;
};

type Progress = "sending" | "paused" | "done";

function progressOf({ uploads, total }: Resend): Progress {
  if (uploads.some((upload) => upload.state.kind === "paused")) return "paused";
  return uploads.length === total && uploads.every((upload) => isSettled(upload.state)) ? "done" : "sending";
}

function messageOf(resend: Resend, progress: Progress, refusals: readonly string[], copy: Messages["record"]): string {
  const { uploads, total, topic } = resend;
  if (progress === "paused") return copy.uploadsPaused;
  if (progress === "sending") return copy.resendSending(total, topic);
  const sent = uploads.filter((upload) => upload.state.kind === "uploaded").length;
  return refusals[0] === undefined
    ? copy.resendSent(sent, topic)
    : copy.resendPartlySent(sent, total, topic, refusals[0]);
}

export function ResendNotice({ resend, lectureHref, onRetryRefused, onLeaveOutRefused }: ResendNoticeProps) {
  const { record: copy } = useMessages();
  const [confirmingLeaveOut, setConfirmingLeaveOut] = useState(false);
  const progress = progressOf(resend);
  const done = progress === "done";
  const refusals = resend.uploads.flatMap((upload) => (upload.state.kind === "rejected" ? [upload.state.message] : []));

  return (
    <>
      <div
        role="status"
        className="flex flex-col items-start gap-1 rounded-control border border-line bg-surface px-4 py-3 text-15"
      >
        <p>{messageOf(resend, progress, refusals, copy)}</p>
        {done && refusals.length > 0 && (
          <div className="flex flex-wrap gap-2 py-1">
            <Button variant="quiet" size={44} onClick={onRetryRefused}>
              {copy.retryRefused}
            </Button>
            <Button variant="danger" size={44} onClick={() => setConfirmingLeaveOut(true)}>
              {copy.leaveOutRefused}
            </Button>
          </div>
        )}
        {done && (
          <Link href={lectureHref} className="inline-flex min-h-tap items-center font-semibold">
            {copy.resendOpen(resend.topic)}
          </Link>
        )}
      </div>
      <ConfirmSheet
        open={confirmingLeaveOut}
        title={copy.leaveOutTitle(refusals.length)}
        confirmLabel={copy.leaveOutConfirm}
        cancelLabel={copy.leaveOutCancel}
        onConfirm={() => {
          setConfirmingLeaveOut(false);
          void onLeaveOutRefused();
        }}
        onCancel={() => setConfirmingLeaveOut(false)}
      >
        <p>{copy.leaveOutBody}</p>
      </ConfirmSheet>
    </>
  );
}
