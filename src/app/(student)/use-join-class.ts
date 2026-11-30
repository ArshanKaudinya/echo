import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { callApi, isOffline, jsonPost, type ApiFailure } from "@/app/call-api";
import { classLabel } from "@/app/_shared/class-label";
import { ClassCode, JoinClassResponse } from "@/contracts/classes";
import { useToast } from "@/components/ui/toast";
import { useMessages } from "@/i18n/i18n-provider";

type JoinError = "notFound" | "invalidCode" | "offline" | "failed";

/** Long enough for a screen reader to start the toast before the page changes under it. */
const ANNOUNCE_BEFORE_OPENING_MS = 1_200;

function joinError(failure: ApiFailure): JoinError {
  if (isOffline(failure)) return "offline";
  if (failure.code === "not_found") return "notFound";
  if (failure.code === "invalid_request") return "invalidCode";
  return "failed";
}

/**
 * Joins the class with that code, announces it, then opens `destination` (already checked to be in that class) or the
 * class page. `error` is the message to show, or null.
 */
export function useJoinClass(destination?: string): { join: (code: FormDataEntryValue | null) => void; error: string | null; isPending: boolean } {
  const { settings } = useMessages();
  const router = useRouter();
  const showToast = useToast();
  const [error, setError] = useState<JoinError | null>(null);
  const [isPending, startTransition] = useTransition();
  const errorMessage: Record<JoinError, string> = {
    notFound: settings.joinNotFound,
    invalidCode: settings.joinInvalidCode,
    offline: settings.offline,
    failed: settings.joinFailed,
  };

  function join(codeInput: FormDataEntryValue | null) {
    const code = ClassCode.safeParse(codeInput);
    if (!code.success) {
      setError("invalidCode");
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = await callApi("/api/classes/join", jsonPost({ code: code.data }), JoinClassResponse);
      if (!result.ok) {
        setError(joinError(result.failure));
        return;
      }
      const { class: joined, alreadyMember } = result.data;
      showToast(alreadyMember ? settings.alreadyMember(classLabel(joined)) : settings.joined(classLabel(joined)));
      await new Promise((resolve) => setTimeout(resolve, ANNOUNCE_BEFORE_OPENING_MS));
      router.replace(destination ?? `/classes/${joined.id}`);
      router.refresh();
    });
  }

  return { join, error: error && errorMessage[error], isPending };
}
