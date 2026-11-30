"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition, type FormEvent } from "react";
import { callApi, jsonRequest, type ApiCall } from "@/app/call-api";
import { TeacherReplyRequest, TeacherReplyText, type TeacherReply } from "@/contracts/doubts";
import { TeacherClassDoubtResponse } from "@/contracts/teacher";
import { Button } from "@/components/ui/button";
import { useMessages } from "@/i18n/i18n-provider";

const REPLY_MAX_LENGTH = TeacherReplyText.maxLength ?? 0;

type TeacherReplyComposerProps = {
  doubtId: string;
  reply: TeacherReply | null;
  onClose: () => void;
};

/** Writes, rewrites or removes the teacher's reply to one class doubt; the page refreshes once the server has it. */
export function TeacherReplyComposer({ doubtId, reply, onClose }: TeacherReplyComposerProps) {
  const copy = useMessages().teacherOverview;
  const router = useRouter();
  const fieldId = useId();
  const hintId = useId();
  const [length, setLength] = useState(reply?.text.length ?? 0);
  const [error, setError] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<"send" | "remove" | null>(null);
  const [, startTransition] = useTransition();

  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const request = TeacherReplyRequest.safeParse({ text: new FormData(event.currentTarget).get("reply") });
    if (!request.success) {
      setError(copy.replyMissing);
      return;
    }
    run("send", () =>
      callApi(`/api/doubts/${doubtId}/reply`, jsonRequest("PUT", request.data), TeacherClassDoubtResponse),
    );
  }

  function remove() {
    run("remove", () => callApi(`/api/doubts/${doubtId}/reply`, { method: "DELETE" }, TeacherClassDoubtResponse));
  }

  function run(action: "send" | "remove", call: () => Promise<ApiCall<TeacherClassDoubtResponse>>) {
    setError(null);
    setPendingAction(action);
    startTransition(async () => {
      const result = await call();
      setPendingAction(null);
      if (!result.ok) {
        setError(result.failure.message);
        return;
      }
      startTransition(() => {
        onClose();
        router.refresh();
      });
    });
  }

  return (
    <form noValidate onSubmit={send} className="flex flex-col gap-2">
      <label htmlFor={fieldId} className="text-14 leading-5.75 font-semibold">
        {copy.replyLabel}
      </label>
      <textarea
        id={fieldId}
        name="reply"
        rows={3}
        defaultValue={reply?.text}
        maxLength={REPLY_MAX_LENGTH}
        aria-describedby={hintId}
        aria-invalid={error !== null || undefined}
        autoFocus
        onInput={(event) => setLength(event.currentTarget.value.length)}
        className="w-full min-w-0 resize-y rounded-control border border-control-edge bg-surface px-3.5 py-3 text-16 leading-normal focus:border-ink focus:outline-hidden aria-invalid:border-danger"
      />
      <p id={hintId} className="flex justify-between gap-3 text-13 text-ink-soft">
        <span>{copy.replyHint}</span>
        <span className="font-mono tabular-nums">{copy.replyLength(length, REPLY_MAX_LENGTH)}</span>
      </p>
      {error && (
        <p role="alert" className="text-14 leading-normal text-danger">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size={44} pending={pendingAction === "send"} disabled={pendingAction === "remove"}>
          {copy.sendReply}
        </Button>
        <Button variant="outline" size={44} onClick={onClose} disabled={pendingAction !== null}>
          {copy.cancel}
        </Button>
        {reply && (
          <Button
            variant="danger"
            size={44}
            className="ml-auto"
            pending={pendingAction === "remove"}
            disabled={pendingAction === "send"}
            onClick={remove}
          >
            {copy.removeReply}
          </Button>
        )}
      </div>
    </form>
  );
}
