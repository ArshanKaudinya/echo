"use client";

import { useState, useTransition, type FormEvent } from "react";
import type { ApiCall } from "@/app/call-api";
import { KeyMomentTitle, type KeyMomentResponse } from "@/contracts/moments";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";
import { useMessages } from "@/i18n/i18n-provider";

type KeyMomentTitleFormProps = {
  defaultTitle: string | null;
  /** Sends the title to the server; the form shows the refusal if there is one */
  save: (title: string) => Promise<ApiCall<KeyMomentResponse>>;
  onSaved: () => void;
  onCancel: () => void;
};

export function KeyMomentTitleForm({ defaultTitle, save, onSaved, onCancel }: KeyMomentTitleFormProps) {
  const copy = useMessages().teacherOverview;
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = KeyMomentTitle.safeParse(new FormData(event.currentTarget).get("title"));
    if (!title.success) {
      setError(copy.momentTitleMissing);
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = await save(title.data);
      if (!result.ok) {
        setError(result.failure.message);
        return;
      }
      startTransition(onSaved);
    });
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-3">
      <TextField
        name="title"
        label={copy.momentTitleLabel}
        placeholder={copy.momentTitlePlaceholder}
        defaultValue={defaultTitle ?? undefined}
        maxLength={KeyMomentTitle.maxLength ?? undefined}
        aria-invalid={error !== null || undefined}
        autoComplete="off"
        autoFocus
      />
      {error && (
        <p role="alert" className="text-14 leading-normal text-danger">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size={44} pending={isPending}>
          {copy.saveMoment}
        </Button>
        <Button variant="outline" size={44} onClick={onCancel}>
          {copy.cancel}
        </Button>
      </div>
    </form>
  );
}
