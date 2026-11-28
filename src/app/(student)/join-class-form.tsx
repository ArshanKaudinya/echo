"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition, type FormEvent } from "react";
import { callApi, isOffline, jsonPost, type ApiFailure } from "@/app/call-api";
import { ClassCode, JoinClassResponse } from "@/contracts/classes";
import { CLASS_CODE_LENGTH } from "@/contracts/enums";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";
import { useToast } from "@/components/ui/toast";
import { useMessages } from "@/i18n/i18n-provider";

type JoinError = "notFound" | "invalidCode" | "offline" | "failed";

function joinError(failure: ApiFailure): JoinError {
  if (isOffline(failure)) return "offline";
  if (failure.code === "not_found") return "notFound";
  if (failure.code === "invalid_request") return "invalidCode";
  return "failed";
}

export function JoinClassForm({ onJoined }: { onJoined?: () => void }) {
  const { settings } = useMessages();
  const router = useRouter();
  const showToast = useToast();
  const errorId = useId();
  const [error, setError] = useState<JoinError | null>(null);
  const [isPending, startTransition] = useTransition();
  const errorMessage: Record<JoinError, string> = {
    notFound: settings.joinNotFound,
    invalidCode: settings.joinInvalidCode,
    offline: settings.joinOffline,
    failed: settings.joinFailed,
  };

  function join(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const code = ClassCode.safeParse(new FormData(form).get("code"));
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
      form.reset();
      showToast(settings.joined(result.data.class.name));
      router.refresh();
      onJoined?.();
    });
  }

  return (
    <form noValidate onSubmit={join} className="flex flex-col gap-2">
      <div className="flex items-end gap-2">
        <TextField
          label={settings.joinCodeLabel}
          name="code"
          className="flex-1"
          maxLength={CLASS_CODE_LENGTH}
          autoCapitalize="characters"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          inputMode="text"
          aria-invalid={error !== null}
          aria-describedby={error ? errorId : undefined}
          onChange={(event) => {
            event.currentTarget.value = event.currentTarget.value.toUpperCase();
          }}
        />
        <Button type="submit" variant="primary" size={48} pending={isPending}>
          {settings.joinSubmit}
        </Button>
      </div>
      {error && (
        <p id={errorId} role="alert" className="text-14 text-danger">
          {errorMessage[error]}
        </p>
      )}
    </form>
  );
}
