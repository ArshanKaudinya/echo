"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { z } from "zod";
import type { Role } from "@/contracts/enums";
import { callApi } from "@/app/call-api";

/** Sign-in has no password, so signing back in creates a new account without the old one's classes. */
const SIGN_OUT_WARNINGS: Record<Role, string> = {
  teacher: "Signing out loses access to your classes on this device. Sign out anyway?",
  student: "Signing out means joining your classes again with their codes, and your earlier questions stay behind. Sign out anyway?",
};

export function SignOutButton({ role }: { role: Role }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function signOut() {
    if (!window.confirm(SIGN_OUT_WARNINGS[role])) return;
    startTransition(async () => {
      const result = await callApi("/api/session", { method: "DELETE" }, z.null());
      if (!result.ok) return;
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
