"use client";

import { z } from "zod";
import { callApi } from "@/app/call-api";
import { secondaryButton } from "@/components/styles";
import { ActionError, useRefreshingAction } from "../lectures/[lectureId]/insights/refreshing-action";

export function RemoveDoubtButton({ doubtId }: { doubtId: string }) {
  const { isPending, error, run } = useRefreshingAction();

  function confirmAndRemove() {
    if (!window.confirm("Remove this doubt from the wall?")) return;
    run(() => callApi(`/api/doubts/${doubtId}`, { method: "DELETE" }, z.null()));
  }

  return (
    <div className="space-y-2">
      <button type="button" disabled={isPending} onClick={confirmAndRemove} className={`${secondaryButton} min-h-11 px-4 text-sm`}>
        {isPending ? "Removing…" : "Remove"}
      </button>
      <ActionError message={error} />
    </div>
  );
}
