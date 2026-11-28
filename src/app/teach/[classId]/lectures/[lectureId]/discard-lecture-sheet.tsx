"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { z } from "zod";
import { callApi } from "@/app/call-api";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";
import { useMessages } from "@/i18n/i18n-provider";

type DiscardLectureSheetProps = {
  classId: string;
  lectureId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/** The one way a teacher discards a draft from its lecture page; a discarded lecture has no page, so it goes back to the class. */
export function DiscardLectureSheet({ classId, lectureId, open, onOpenChange }: DiscardLectureSheetProps) {
  const { teacher: t } = useMessages();
  const router = useRouter();
  const showToast = useToast();
  const titleId = useId();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function changeOpen(next: boolean) {
    setError(null);
    onOpenChange(next);
  }

  function discard() {
    setError(null);
    startTransition(async () => {
      const result = await callApi(`/api/lectures/${lectureId}`, { method: "DELETE" }, z.null());
      if (!result.ok) {
        setError(result.failure.message);
        return;
      }
      showToast(t.draftDiscarded);
      router.push(`/teach/${classId}`);
    });
  }

  return (
    <Sheet open={open} onOpenChange={changeOpen} labelledBy={titleId} maxHeight="80vh" closeLabel={t.close}>
      <div className="flex flex-col gap-4 px-5 pt-2 pb-6">
        <h2 id={titleId} className="font-serif text-20 font-semibold">
          {t.discardTitle}
        </h2>
        <p className="text-15 leading-normal text-ink-soft">{t.discardBody}</p>
        {error && (
          <p role="alert" className="text-14 leading-normal text-danger">
            {error}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" size={48} pending={isPending} onClick={discard}>
            {t.discardConfirm}
          </Button>
          <Button variant="outline" size={48} onClick={() => changeOpen(false)}>
            {t.discardCancel}
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
