"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { z } from "zod";
import { callApi, isOffline } from "@/app/call-api";
import type { ClassSummary } from "@/contracts/classes";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";
import { useMessages } from "@/i18n/i18n-provider";

export function LeaveClassButton({ joinedClass }: { joinedClass: Pick<ClassSummary, "id" | "name"> }) {
  const { settings, account } = useMessages();
  const router = useRouter();
  const showToast = useToast();
  const titleId = useId();
  const [confirming, setConfirming] = useState(false);
  const [isPending, startTransition] = useTransition();

  function leave() {
    startTransition(async () => {
      const result = await callApi(`/api/classes/${joinedClass.id}/membership`, { method: "DELETE" }, z.null());
      if (!result.ok) {
        showToast(isOffline(result.failure) ? settings.offline : settings.leaveFailed);
        return;
      }
      setConfirming(false);
      showToast(settings.left(joinedClass.name));
      router.refresh();
    });
  }

  return (
    <>
      <Button
        variant="quiet"
        size={36}
        aria-label={settings.leaveLabel(joinedClass.name)}
        onClick={() => setConfirming(true)}
      >
        {settings.leave}
      </Button>
      <Sheet open={confirming} onOpenChange={setConfirming} labelledBy={titleId} maxHeight="80vh" closeLabel={account.close}>
        <div className="flex flex-col gap-4 px-5 pt-2 pb-6">
          <h2 id={titleId} className="font-serif text-20 font-semibold">
            {settings.leaveTitle(joinedClass.name)}
          </h2>
          <p className="text-15 leading-normal text-ink-soft">{settings.leaveWarning}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" size={48} pending={isPending} onClick={leave}>
              {settings.leaveConfirm}
            </Button>
            <Button variant="outline" size={48} onClick={() => setConfirming(false)}>
              {settings.leaveCancel}
            </Button>
          </div>
        </div>
      </Sheet>
    </>
  );
}
