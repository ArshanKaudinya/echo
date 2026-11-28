"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type FormEvent, type KeyboardEvent } from "react";
import { callApi, jsonRequest } from "@/app/call-api";
import { LectureResponse, UpdateLectureRequest } from "@/contracts/lectures";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";
import { useMessages } from "@/i18n/i18n-provider";

type RenameLectureFormProps = {
  lectureId: string;
  title: string;
  onRenamed: (title: string) => void;
  onCancel: () => void;
};

/** Enter saves and Escape cancels; `onRenamed` runs inside the transition that refreshes the page. */
export function RenameLectureForm({ lectureId, title, onRenamed, onCancel }: RenameLectureFormProps) {
  const { teacher: t } = useMessages();
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const topic = String(new FormData(event.currentTarget).get("topic") ?? "");
    const request = UpdateLectureRequest.safeParse({ topic });
    if (!request.success) {
      setError(topic.trim() === "" ? t.titleMissing : t.titleTooLong);
      return;
    }
    if (request.data.topic === title) {
      onCancel();
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = await callApi(`/api/lectures/${lectureId}`, jsonRequest("PATCH", request.data), LectureResponse);
      if (!result.ok) {
        setError(result.failure.message);
        return;
      }
      startTransition(() => {
        onRenamed(result.data.lecture.topic);
        router.refresh();
      });
    });
  }

  function cancelOnEscape(event: KeyboardEvent<HTMLFormElement>) {
    if (event.key !== "Escape") return;
    event.preventDefault();
    onCancel();
  }

  return (
    <form noValidate onSubmit={save} onKeyDown={cancelOnEscape} className="flex max-w-140 flex-col gap-2">
      <TextField
        ref={inputRef}
        name="topic"
        label={t.lectureTitle}
        hideLabel
        defaultValue={title}
        autoComplete="off"
        aria-invalid={error !== null}
      />
      {error && (
        <p role="alert" className="text-14 leading-normal text-danger">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" size={44} pending={isPending}>
          {t.saveTitle}
        </Button>
        <Button variant="outline" size={44} onClick={onCancel}>
          {t.cancelRename}
        </Button>
      </div>
    </form>
  );
}
