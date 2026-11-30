"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { z } from "zod";
import { callApi } from "@/app/call-api";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";
import type { TeacherClassDoubt } from "@/contracts/teacher";
import { useMessages } from "@/i18n/i18n-provider";

type HideDoubtSheetProps = {
  /** The doubt to confirm hiding, or null while the sheet is closed */
  doubt: Pick<TeacherClassDoubt, "id" | "text" | "teacherReply"> | null;
  onClose: () => void;
};

/** Hiding deletes the class doubt; its author keeps the question privately, so the teacher confirms first. */
export function HideDoubtSheet({ doubt, onClose }: HideDoubtSheetProps) {
  const { teacherOverview: copy, teacher } = useMessages();
  const router = useRouter();
  const showToast = useToast();
  const titleId = useId();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function close() {
    setError(null);
    onClose();
  }

  function hide(doubtId: string) {
    setError(null);
    startTransition(async () => {
      const result = await callApi(
        `/api/doubts/${doubtId}`,
        { method: "DELETE" },
        z.null(),
      );
      if (!result.ok) {
        setError(result.failure.message);
        return;
      }
      showToast(copy.doubtHidden);
      startTransition(() => {
        onClose();
        router.refresh();
      });
    });
  }

  return (
    <Sheet
      open={doubt !== null}
      onOpenChange={(open) => {
        if (!open) close();
      }}
      labelledBy={titleId}
      maxHeight="80vh"
      closeLabel={teacher.close}
    >
      <div className="flex flex-col gap-4 px-5 pt-2 pb-6">
        <h2 id={titleId} className="font-serif text-20 font-semibold">
          {copy.hideTitle}
        </h2>
        {doubt && (
          <p className="text-15 leading-5.75 font-semibold">{doubt.text}</p>
        )}
        <p className="text-15 leading-normal text-ink-soft">{copy.hideBody}</p>
        {doubt?.teacherReply && (
          <p className="text-15 leading-normal font-semibold">
            {copy.hideDropsReply}
          </p>
        )}
        {error && (
          <p role="alert" className="text-14 leading-normal text-danger">
            {error}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            variant="primary"
            size={48}
            pending={isPending}
            onClick={() => doubt && hide(doubt.id)}
          >
            {copy.hideFromClass}
          </Button>
          <Button variant="outline" size={48} onClick={close}>
            {copy.hideCancel}
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
