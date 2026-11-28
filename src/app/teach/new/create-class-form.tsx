"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { callApi, jsonPost } from "@/app/call-api";
import { CreateClassResponse } from "@/contracts/classes";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";
import { useMessages } from "@/i18n/i18n-provider";

export function CreateClassForm() {
  const { teacher: t } = useMessages();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name") ?? "").trim();
    const subject = String(form.get("subject") ?? "").trim();
    setError(null);
    startTransition(async () => {
      const result = await callApi("/api/classes", jsonPost({ name, subject: subject || null }), CreateClassResponse);
      if (!result.ok) {
        setError(result.failure.message);
        return;
      }
      router.push(`/teach/${result.data.class.id}`);
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <TextField label={t.className} name="name" placeholder={t.classNamePlaceholder} required maxLength={80} autoComplete="off" />
      <TextField label={t.subject} name="subject" placeholder={t.subjectPlaceholder} maxLength={40} autoComplete="off" />
      {error && (
        <p role="alert" className="text-14 leading-normal text-danger">
          {error}
        </p>
      )}
      <Button type="submit" variant="primary" size={48} pending={isPending}>
        {t.create}
      </Button>
    </form>
  );
}
