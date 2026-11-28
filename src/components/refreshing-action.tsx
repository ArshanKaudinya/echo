"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { ApiCall } from "@/app/call-api";

/** Runs one API call and, when it succeeds, re-renders the page's server data. */
export function useRefreshingAction() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function run(action: () => Promise<ApiCall<unknown>>, onSuccess?: () => void) {
    startTransition(async () => {
      setError(null);
      const result = await action();
      if (!result.ok) {
        setError(result.failure.message);
        return;
      }
      onSuccess?.();
      router.refresh();
    });
  }

  return { isPending, error, run };
}

export function ActionError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-xl bg-accent-soft px-4 py-3 text-sm text-danger">
      {message}
    </p>
  );
}
