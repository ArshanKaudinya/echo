"use client";

import { z } from "zod";
import { BuildGlossaryResponse } from "@/contracts/glossary";
import { LectureResponse } from "@/contracts/lectures";
import { ActionError, useRefreshingAction } from "@/components/refreshing-action";
import { primaryButton, secondaryButton } from "@/components/styles";
import { callApi } from "@/app/call-api";

export function EndLectureButton({ lectureId }: { lectureId: string }) {
  const { isPending, error, run } = useRefreshingAction();

  return (
    <div className="space-y-3">
      <button
        type="button"
        disabled={isPending}
        onClick={() => run(() => callApi(`/api/lectures/${lectureId}/end`, { method: "POST" }, LectureResponse))}
        className={`${primaryButton} w-full`}
      >
        {isPending ? "Ending…" : "End class"}
      </button>
      <ActionError message={error} />
    </div>
  );
}

export function PublishLectureButton({ lectureId }: { lectureId: string }) {
  const { isPending, error, run } = useRefreshingAction();

  return (
    <div className="space-y-3">
      <button
        type="button"
        disabled={isPending}
        onClick={() => run(() => callApi(`/api/lectures/${lectureId}/publish`, { method: "POST" }, LectureResponse))}
        className={`${primaryButton} w-full`}
      >
        {isPending ? "Publishing…" : "Publish"}
      </button>
      <ActionError message={error} />
    </div>
  );
}

export function BuildGlossaryButton({ lectureId }: { lectureId: string }) {
  const { isPending, error, run } = useRefreshingAction();

  return (
    <div className="space-y-3">
      <button
        type="button"
        disabled={isPending}
        onClick={() => run(() => callApi(`/api/lectures/${lectureId}/glossary`, { method: "POST" }, BuildGlossaryResponse))}
        className={`${secondaryButton} w-full`}
      >
        {isPending ? "Learning terms…" : "Build glossary"}
      </button>
      <ActionError message={error} />
    </div>
  );
}

export function DeleteSegmentButton({ segmentId }: { segmentId: string }) {
  const { isPending, error, run } = useRefreshingAction();

  function confirmAndDelete() {
    if (!window.confirm("Delete this part of the recording? This can't be undone.")) return;
    run(() => callApi(`/api/segments/${segmentId}`, { method: "DELETE" }, z.null()));
  }

  return (
    <div className="space-y-2">
      <button type="button" disabled={isPending} onClick={confirmAndDelete} className={`${secondaryButton} min-h-11 px-4 text-sm`}>
        {isPending ? "Deleting…" : "Delete"}
      </button>
      <ActionError message={error} />
    </div>
  );
}
