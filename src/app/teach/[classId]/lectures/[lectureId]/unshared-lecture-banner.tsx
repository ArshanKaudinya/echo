"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { callApi, jsonPost } from "@/app/call-api";
import { LectureResponse } from "@/contracts/lectures";
import { RetranscribeResponse, type LectureCoverage } from "@/contracts/teacher";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { useMessages } from "@/i18n/i18n-provider";
import { ConfirmSheet } from "../../record/confirm-sheet";
import { recordingGaps } from "../../record/recording-gaps";
import { DiscardLectureSheet } from "./discard-lecture-sheet";

type UnsharedStatus = "draft" | "recording";

/** Another device knows of no recorded parts; the server seals the count at the parts it holds. */
const PARTS_RECORDED_ON_THIS_DEVICE = 0;

/**
 * A draft can be shared or discarded from here, with the same gaps and confirmation as the recorder's review; a
 * recording left open on some device can be finished, which makes it a draft.
 */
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
  const { teacher: t, record: recordCopy } = useMessages();
  const router = useRouter();
  const showToast = useToast();
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<"discard" | "share_with_gaps" | null>(null);
  const [isPending, startTransition] = useTransition();
  const [isRetrying, startRetry] = useTransition();
  const isDraft = status === "draft";
  const isEmpty = isDraft && coverage.receivedParts === 0;
  const gaps = isDraft ? recordingGaps(coverage, recordCopy) : [];
  const notes = isDraft && coverage.silentParts > 0 ? [...gaps, recordCopy.partsSilent(coverage.silentParts)] : gaps;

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

  function share(acceptGaps: boolean) {
    setConfirming(null);
    setError(null);
    startTransition(async () => {
      const result = await callApi(`/api/lectures/${lectureId}/publish`, jsonPost({ acceptGaps }), LectureResponse);
      if (!result.ok) {
        setError(result.failure.message);
        return;
      }
      showToast(t.sharedWith(classLabel));
      router.refresh();
    });
  }

  function finishRecording() {
    setError(null);
    startTransition(async () => {
      const result = await callApi(
        `/api/lectures/${lectureId}/end`,
        jsonPost({ recordedParts: PARTS_RECORDED_ON_THIS_DEVICE }),
        LectureResponse,
      );
      if (!result.ok) {
        setError(result.failure.message);
        return;
      }
      router.refresh();
    });
  }

  function act() {
    if (!isDraft) finishRecording();
    else if (gaps.length > 0) setConfirming("share_with_gaps");
    else share(false);
  }

  return (
    <div className="flex flex-col gap-2 rounded-menu border border-draft-edge bg-draft px-4 py-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-15 leading-snug font-medium">{isDraft ? t.draftNotice : t.recordingNotice}</p>
        <div className="flex flex-wrap items-center gap-2">
          {isDraft && (
            <Button variant="danger" size={44} disabled={isPending} onClick={() => setConfirming("discard")}>
              {t.discardDraft}
            </Button>
          )}
          <Button variant="primary" size={44} pending={isPending} disabled={isEmpty || isRetrying} onClick={act}>
            {isDraft ? t.shareWith(classLabel) : t.finishRecording}
          </Button>
        </div>
      </div>
      {isEmpty && <p className="text-14 leading-normal text-ink-soft">{t.noRecordedAudio}</p>}
      {!isEmpty && notes.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <ul className="flex flex-col text-14 leading-normal text-ink-soft">
            {notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
          {coverage.failedParts > 0 && (
            <Button variant="quiet" size={36} pending={isRetrying} disabled={isPending} onClick={retryCaptions}>
              {t.retryCaptions}
            </Button>
          )}
        </div>
      )}
      {isDraft && (
        <>
          <DiscardLectureSheet
            classId={classId}
            lectureId={lectureId}
            open={confirming === "discard"}
            onOpenChange={(open) => setConfirming(open ? "discard" : null)}
          />
          <ConfirmSheet
            open={confirming === "share_with_gaps"}
            title={recordCopy.shareGapsTitle}
            confirmLabel={recordCopy.shareGapsConfirm}
            cancelLabel={recordCopy.shareGapsCancel}
            onConfirm={() => share(true)}
            onCancel={() => setConfirming(null)}
          >
            {gaps.map((gap) => (
              <p key={gap}>{gap}</p>
            ))}
            <p>{recordCopy.shareGapsConsequence}</p>
          </ConfirmSheet>
        </>
      )}
      {error && (
        <p role="alert" className="text-14 leading-normal text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
