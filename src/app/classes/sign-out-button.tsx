"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

export function SignOutButton() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function signOut() {
    startTransition(async () => {
      const response = await fetch("/api/session", { method: "DELETE" }).catch(() => null);
      if (!response?.ok) return;
      router.replace("/");
      router.refresh();
    });
  }

  return (
    <button
      type="button"
      onClick={signOut}
      disabled={isPending}
      className="min-h-11 shrink-0 rounded-full border border-line px-4 text-sm font-medium hover:bg-paper-deep disabled:text-ink-soft"
    >
      Sign out
    </button>
  );
}
