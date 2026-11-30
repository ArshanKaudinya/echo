import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { z } from "zod";
import { callApi } from "@/app/call-api";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { useMessages } from "@/i18n/i18n-provider";
import { look, type DoubtCardVariant } from "./doubt-card-look";

const NoContent = z.null();

type RemoveSharedDoubtProps = {
  doubtId: string;
  /** Removing the doubt deletes the teacher's reply on it too, so the warning says so. */
  hasTeacherReply: boolean;
  variant: DoubtCardVariant;
  onRemoved: () => void;
};

/** The author takes their doubt back out of the class doubts, after confirming; its votes go with it. */
export function RemoveSharedDoubt({
  doubtId,
  hasTeacherReply,
  variant,
  onRemoved,
}: RemoveSharedDoubtProps) {
  const { doubts } = useMessages();
  const router = useRouter();
  const showToast = useToast();
  const [confirming, setConfirming] = useState(false);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();
  const { buttonSize } = look[variant];

  function remove() {
    setFailed(false);
    startTransition(async () => {
      const result = await callApi(
        `/api/doubts/${doubtId}`,
        { method: "DELETE" },
        NoContent,
      );
      if (!result.ok && result.failure.status !== 404) {
        setFailed(true);
        return;
      }
      onRemoved();
      showToast(doubts.removedToast);
      router.refresh();
    });
  }

  if (!confirming) {
    return (
      <Button
        variant="quiet"
        size={buttonSize}
        className="self-start"
        onClick={() => setConfirming(true)}
      >
        {doubts.removeFromClass}
      </Button>
    );
  }
  return (
    <div
      role="group"
      aria-label={doubts.removeFromClass}
      className="flex flex-col gap-2.5 rounded-control border border-line bg-surface p-3"
    >
      <p className="text-14 leading-5">
        {doubts.removeWarning}
        {hasTeacherReply && ` ${doubts.removeDropsReply}`}
      </p>
      {failed && (
        <p role="alert" className="text-14 text-danger">
          {doubts.removeFailed}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" size={44} pending={pending} onClick={remove}>
          {doubts.confirmRemove}
        </Button>
        <Button
          variant="quiet"
          size={44}
          disabled={pending}
          onClick={() => setConfirming(false)}
        >
          {doubts.keepShared}
        </Button>
      </div>
    </div>
  );
}
