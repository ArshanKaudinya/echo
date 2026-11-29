"use client";

import { useId } from "react";
import { Button } from "@/components/ui/button";
import { useMessages } from "@/i18n/i18n-provider";
import { useJoinClass } from "../use-join-class";

/** The one confirmation a join link asks for; it takes focus so Enter joins. */
export function JoinInvitedClassButton({ code }: { code: string }) {
  const { settings } = useMessages();
  const errorId = useId();
  const { join, error, isPending } = useJoinClass();

  return (
    <div className="flex flex-col gap-2">
      <Button
        variant="primary"
        size={48}
        pending={isPending}
        autoFocus
        aria-describedby={error ? errorId : undefined}
        onClick={() => join(code)}
      >
        {settings.joinInvitedSubmit}
      </Button>
      {error && (
        <p id={errorId} role="alert" className="text-14 text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
