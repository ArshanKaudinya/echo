"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { callApi } from "@/app/call-api";
import { LectureResponse } from "@/contracts/lectures";
import { RetranscribeResponse, type LectureCoverage } from "@/contracts/teacher";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { useMessages } from "@/i18n/i18n-provider";
import { DiscardLectureSheet } from "./discard-lecture-sheet";

type UnsharedStatus = "draft" | "recording";

/** A draft can be shared or discarded from here; a recording left open on some device can be finished, which makes it a draft. */
export function UnsharedLectureBanner({
  classId,
  lectureId,
  status,
  classLabel,
  coverage,
}: {
  classId: string;
  lectureId: string;
  status: UnsharedStatus;
  classLabel: string;
  coverage: LectureCoverage;
}) {
  const { teacher: t } = useMessages();
  const router = useRouter();
  const showToast = useToast();
  const [error, setError] = useState<string | null>(null);
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [isRetrying, startRetry] = useTransition();
  const isDraft = status === "draft";
  const transcribedParts = coverage.receivedParts - coverage.failedParts;
  const isEmpty = isDraft && coverage.receivedParts === 0;
  const lacksCaptions = isDraft && coverage.failedParts > 0;

  function retryCaptions() {
    setError(null);
    startRetry(async () => {
      const result = await callApi(`/api/lectures/${lectureId}/retranscribe`, { method: "POST" }, RetranscribeResponse);
      if (!result.ok) {
        setError(result.failure.message);
        return;
      }
      router.refresh();
    });
  }

  function act() {
    setError(null);
    startTransition(async () => {
      const action = status === "draft" ? "publish" : "end";
      const result = await callApi(`/api/lectures/${lectureId}/${action}`, { method: "POST" }, LectureResponse);
      if (!result.ok) {
        setError(result.failure.message);
        return;
      }
      if (status === "draft") showToast(t.sharedWith(classLabel));
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-2 rounded-menu border border-draft-edge bg-draft px-4 py-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-15 leading-snug font-medium">{status === "draft" ? t.draftNotice : t.recordingNotice}</p>
        <div className="flex flex-wrap items-center gap-2">
          {status === "draft" && (
            <Button variant="danger" size={44} disabled={isPending} onClick={() => setConfirmingDiscard(true)}>
              {t.discardDraft}
            </Button>
          )}
          <Button variant="primary" size={44} pending={isPending} disabled={isEmpty || isRetrying} onClick={act}>
            {status === "draft" ? t.shareWith(classLabel) : t.finishRecording}
          </Button>
        </div>
      </div>
      {isEmpty && <p className="text-14 leading-normal text-ink-soft">{t.noRecordedAudio}</p>}
      {lacksCaptions && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <p className="text-14 leading-normal text-ink-soft">{t.captionedParts(transcribedParts, coverage.receivedParts)}</p>
          <Button variant="quiet" size={36} pending={isRetrying} disabled={isPending} onClick={retryCaptions}>
            {t.retryCaptions}
          </Button>
        </div>
      )}
      {status === "draft" && (
        <DiscardLectureSheet
          classId={classId}
          lectureId={lectureId}
          open={confirmingDiscard}
          onOpenChange={setConfirmingDiscard}
        />
      )}
      {error && (
        <p role="alert" className="text-14 leading-normal text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
