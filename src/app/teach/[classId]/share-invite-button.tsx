"use client";

import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { useMessages } from "@/i18n/i18n-provider";
import { joinLink } from "./join-link";

function isShareCancelled(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

/** The system share sheet where the browser has one; otherwise, or if sharing fails, the link is copied. */
export function ShareInviteButton({ code, className }: { code: string; className?: string }) {
  const { teacherHome: t } = useMessages();
  const showToast = useToast();

  async function share() {
    const url = joinLink(location.origin, code);
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ url });
        return;
      } catch (error) {
        if (isShareCancelled(error)) return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      showToast(t.inviteCopied);
    } catch {
      showToast(t.inviteCopyFailed);
    }
  }

  return (
    <Button variant="outline" size={44} onClick={share} className={className}>
      {t.shareInvite}
    </Button>
  );
}
