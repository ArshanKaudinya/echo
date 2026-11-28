"use client";

import { callApi } from "@/app/call-api";
import { DraftFaqsResponse } from "@/contracts/faqs";
import { primaryButton } from "@/components/styles";
import { ActionError, useRefreshingAction } from "@/components/refreshing-action";

export function DraftFaqsButton({
  lectureId,
  isRedraft,
  disabled,
}: {
  lectureId: string;
  isRedraft: boolean;
  disabled: boolean;
}) {
  const { isPending, error, run } = useRefreshingAction();

  return (
    <div className="space-y-3">
      <button
        type="button"
        disabled={disabled || isPending}
        onClick={() => run(() => callApi(`/api/lectures/${lectureId}/faqs/draft`, { method: "POST" }, DraftFaqsResponse))}
        className={`${primaryButton} w-full`}
      >
        {isPending ? "Drafting…" : isRedraft ? "Redraft" : "Draft FAQs"}
      </button>
      <ActionError message={error} />
    </div>
  );
}
