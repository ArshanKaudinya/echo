"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { callApi } from "@/app/call-api";
import { LectureResponse } from "@/contracts/lectures";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { useMessages } from "@/i18n/i18n-provider";

type UnshareLectureSheetProps = {
  lectureId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function UnshareLectureSheet({ lectureId, open, onOpenChange }: UnshareLectureSheetProps) {
  const { teacher: t } = useMessages();
  const router = useRouter();
  const titleId = useId();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function changeOpen(next: boolean) {
    setError(null);
    onOpenChange(next);
  }

  function unshare() {
    setError(null);
    startTransition(async () => {
      const result = await callApi(`/api/lectures/${lectureId}/unpublish`, { method: "POST" }, LectureResponse);
      if (!result.ok) {
        setError(result.failure.message);
        return;
      }
      onOpenChange(false);
      router.refresh();
    });
  }

  return (
    <Sheet open={open} onOpenChange={changeOpen} labelledBy={titleId} maxHeight="80vh" closeLabel={t.close}>
      <div className="flex flex-col gap-4 px-5 pt-2 pb-6">
        <h2 id={titleId} className="font-serif text-20 font-semibold">
          {t.unshareTitle}
        </h2>
        <p className="text-15 leading-normal text-ink-soft">{t.unshareBody}</p>
        {error && (
          <p role="alert" className="text-14 leading-normal text-danger">
            {error}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" size={48} pending={isPending} onClick={unshare}>
            {t.unshareConfirm}
          </Button>
          <Button variant="outline" size={48} onClick={() => changeOpen(false)}>
            {t.unshareCancel}
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
