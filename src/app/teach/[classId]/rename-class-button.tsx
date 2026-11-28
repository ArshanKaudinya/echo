"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition, type FormEvent } from "react";
import { callApi, jsonRequest } from "@/app/call-api";
import { UpdateClassRequest, UpdateClassResponse } from "@/contracts/classes";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { TextField } from "@/components/ui/text-field";
import { useToast } from "@/components/ui/toast";
import { useMessages } from "@/i18n/i18n-provider";

type RenameClassButtonProps = { classId: string; name: string; subject: string | null };

export function RenameClassButton({ classId, name, subject }: RenameClassButtonProps) {
  const { teacherHome: t, teacher, account } = useMessages();
  const router = useRouter();
  const showToast = useToast();
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function changeOpen(next: boolean) {
    setOpen(next);
    setError(null);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const subjectText = String(form.get("subject") ?? "").trim();
    const request = UpdateClassRequest.safeParse({ name: form.get("name"), subject: subjectText || null });
    if (!request.success) {
      setError(t.invalidClass);
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = await callApi(`/api/classes/${classId}`, jsonRequest("PATCH", request.data), UpdateClassResponse);
      if (!result.ok) {
        setError(result.failure.message);
        return;
      }
      setOpen(false);
      showToast(t.classSaved);
      router.refresh();
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => changeOpen(true)}
        className="-mb-2 min-h-11 self-center px-2 text-14 font-semibold text-ink-soft underline decoration-control-edge underline-offset-4 hover:text-ink hover:decoration-ink"
      >
        {t.editClass}
      </button>
      <Sheet open={open} onOpenChange={changeOpen} labelledBy={titleId} maxHeight="86vh" closeLabel={account.close}>
        {open && (
          <form onSubmit={submit} className="flex flex-col gap-4 px-5 pt-2 pb-6">
            <h2 id={titleId} className="font-serif text-20 font-semibold">
              {t.editClassTitle}
            </h2>
            <TextField
              label={teacher.className}
              name="name"
              defaultValue={name}
              required
              maxLength={80}
              autoComplete="off"
            />
            <TextField
              label={teacher.subject}
              name="subject"
              defaultValue={subject ?? ""}
              placeholder={teacher.subjectPlaceholder}
              maxLength={40}
              autoComplete="off"
            />
            {error && (
              <p role="alert" className="text-14 leading-normal text-danger">
                {error}
              </p>
            )}
            <Button type="submit" variant="primary" size={48} pending={isPending}>
              {t.save}
            </Button>
          </form>
        )}
      </Sheet>
    </>
  );
}
