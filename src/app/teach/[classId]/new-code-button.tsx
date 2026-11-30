"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { callApi } from "@/app/call-api";
import { UpdateClassResponse } from "@/contracts/classes";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { useMessages } from "@/i18n/i18n-provider";

type Step = { kind: "closed" } | { kind: "confirming" } | { kind: "done"; code: string };

/** Teachers never see who joined, so a new code is how they stop more people joining with the old one. */
export function NewCodeButton({ classId }: { classId: string }) {
  const { teacherHome: t, account } = useMessages();
  const router = useRouter();
  const titleId = useId();
  const [step, setStep] = useState<Step>({ kind: "closed" });
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function close() {
    setError(null);
    setStep({ kind: "closed" });
  }

  function makeNewCode() {
    setError(null);
    startTransition(async () => {
      const result = await callApi(`/api/classes/${classId}/code`, { method: "POST" }, UpdateClassResponse);
      if (!result.ok) {
        setError(result.failure.message);
        return;
      }
      setStep({ kind: "done", code: result.data.class.code });
      router.refresh();
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setStep({ kind: "confirming" })}
        className="-mb-2 min-h-11 px-2 text-14 font-semibold text-ink-soft underline decoration-control-edge underline-offset-4 hover:text-ink hover:decoration-ink"
      >
        {t.newCode}
      </button>
      <Sheet
        open={step.kind !== "closed"}
        onOpenChange={(open) => {
          if (!open) close();
        }}
        labelledBy={titleId}
        maxHeight="80vh"
        closeLabel={account.close}
      >
        {step.kind === "done" ? (
          <div className="flex flex-col items-start gap-4 px-5 pt-2 pb-6">
            <h2 id={titleId} className="font-serif text-20 font-semibold">
              {t.newCodeReady}
            </h2>
            <p className="rounded-card border border-line bg-canvas px-5 py-3 font-mono text-30 leading-none font-semibold tracking-widest">
              {step.code}
            </p>
            <p className="text-15 leading-normal text-ink-soft">{t.newCodeShare}</p>
            <Button variant="primary" size={48} onClick={close}>
              {t.done}
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-4 px-5 pt-2 pb-6">
            <h2 id={titleId} className="font-serif text-20 font-semibold">
              {t.newCodeTitle}
            </h2>
            <p className="text-15 leading-normal text-ink-soft">{t.newCodeBody}</p>
            {error && (
              <p role="alert" className="text-14 leading-normal text-danger">
                {error}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" size={48} pending={isPending} onClick={makeNewCode}>
                {t.newCodeConfirm}
              </Button>
              <Button variant="outline" size={48} onClick={close}>
                {t.newCodeCancel}
              </Button>
            </div>
          </div>
        )}
      </Sheet>
    </>
  );
}
