"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { callApi } from "@/app/call-api";
import { LectureResponse } from "@/contracts/lectures";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { useMessages } from "@/i18n/i18n-provider";

type UnsharedStatus = "draft" | "recording";

/** A draft can be shared from here; a recording left open on some device can be finished, which makes it a draft. */
export function UnsharedLectureBanner({
  lectureId,
  status,
  classLabel,
}: {
  lectureId: string;
  status: UnsharedStatus;
  classLabel: string;
}) {
  const { teacher: t } = useMessages();
  const router = useRouter();
  const showToast = useToast();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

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
        <Button variant="primary" size={44} pending={isPending} onClick={act}>
          {status === "draft" ? t.shareWith(classLabel) : t.finishRecording}
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-14 leading-normal text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
