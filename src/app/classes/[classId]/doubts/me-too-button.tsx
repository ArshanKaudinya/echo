"use client";

import { startTransition, useOptimistic, useState } from "react";
import { callApi } from "@/app/call-api";
import { DoubtResponse, type Doubt } from "@/contracts/doubts";

type MeToo = Pick<Doubt, "meTooCount" | "meTooByMe">;

/** Shows the tap at once and rolls it back if Echo refuses it. */
export function MeTooButton({ doubtId, initial }: { doubtId: string; initial: MeToo }) {
  const [confirmed, setConfirmed] = useState(initial);
  const [shown, setShown] = useOptimistic(confirmed);
  const [error, setError] = useState<string | null>(null);

  function toggle() {
    const next: MeToo = shown.meTooByMe
      ? { meTooByMe: false, meTooCount: shown.meTooCount - 1 }
      : { meTooByMe: true, meTooCount: shown.meTooCount + 1 };
    startTransition(async () => {
      setError(null);
      setShown(next);
      const result = await callApi(
        `/api/doubts/${doubtId}/me-too`,
        { method: next.meTooByMe ? "PUT" : "DELETE" },
        DoubtResponse,
      );
      startTransition(() => {
        if (result.ok) setConfirmed({ meTooCount: result.data.doubt.meTooCount, meTooByMe: result.data.doubt.meTooByMe });
        else setError(result.failure.message);
      });
    });
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={toggle}
        aria-pressed={shown.meTooByMe}
        className={`inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-semibold ${
          shown.meTooByMe
            ? "border-accent bg-accent text-paper hover:bg-accent-deep"
            : "border-line bg-paper text-ink hover:bg-paper-deep"
        }`}
      >
        Me too
        <span className="tabular-nums">{shown.meTooCount}</span>
      </button>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
