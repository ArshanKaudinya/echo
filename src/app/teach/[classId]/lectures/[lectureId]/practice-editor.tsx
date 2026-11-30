"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { z } from "zod";
import { callApi, jsonRequest } from "@/app/call-api";
import { PracticePutResponse, PracticeQuestion, type PracticePutRequest } from "@/contracts/teacher";
import { Button } from "@/components/ui/button";
import { SectionLabel } from "@/components/ui/section-label";
import { TextField } from "@/components/ui/text-field";
import { useMessages } from "@/i18n/i18n-provider";
import type { Messages } from "@/i18n/messages";

type Mode = "viewing" | "editing" | "confirming_delete";

type PracticeEditorProps = {
  lectureId: string;
  practice: PracticeQuestion | null;
  /** Shown under a saved question, e.g. `<PracticeSummary>` */
  children?: ReactNode;
};

/** The lecture's one practice question: add, edit or delete it. Changes land through a page refresh. */
export function PracticeEditor({ lectureId, practice, children }: PracticeEditorProps) {
  const t = useMessages().practice;
  const router = useRouter();
  const headingId = useId();
  const [mode, setMode] = useState<Mode>("viewing");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function changeMode(next: Mode) {
    setError(null);
    setMode(next);
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const request = PracticeQuestion.safeParse({ question: form.get("question"), answer: form.get("answer") });
    if (!request.success) {
      setError(invalidMessage(form, t));
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = await callApi(
        `/api/lectures/${lectureId}/practice`,
        jsonRequest("PUT", { ...request.data, change: "wording" } satisfies PracticePutRequest),
        PracticePutResponse,
      );
      if (!result.ok) {
        setError(result.failure.message);
        return;
      }
      startTransition(() => {
        setMode("viewing");
        router.refresh();
      });
    });
  }

  function remove() {
    setError(null);
    startTransition(async () => {
      const result = await callApi(`/api/lectures/${lectureId}/practice`, { method: "DELETE" }, z.null());
      if (!result.ok) {
        setError(result.failure.message);
        return;
      }
      startTransition(() => {
        setMode("viewing");
        router.refresh();
      });
    });
  }

  const errorNote = error && (
    <p role="alert" className="text-14 leading-normal text-danger">
      {error}
    </p>
  );

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <h2 id={headingId} className="text-17 font-semibold">
        {t.editorHeading}
      </h2>
      {mode === "editing" ? (
        <form noValidate onSubmit={save} className="flex max-w-140 flex-col gap-3">
          <TextField name="question" label={t.questionLabel} defaultValue={practice?.question} autoComplete="off" autoFocus />
          <TextField name="answer" label={t.teacherAnswerLabel} defaultValue={practice?.answer} autoComplete="off" />
          {errorNote}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size={44} pending={isPending}>
              {t.save}
            </Button>
            <Button variant="outline" size={44} onClick={() => changeMode("viewing")}>
              {t.cancel}
            </Button>
          </div>
        </form>
      ) : practice ? (
        <div className="flex flex-col gap-3 border-t border-row-line pt-3">
          <p className="text-15 leading-5.75 font-semibold whitespace-pre-line">{practice.question}</p>
          <div className="flex flex-col gap-1">
            <SectionLabel>{t.answerHeading}</SectionLabel>
            <p className="text-15 leading-5.75 whitespace-pre-line">{practice.answer}</p>
          </div>
          {children}
          {mode === "confirming_delete" ? (
            <div className="flex flex-col gap-2">
              <p className="text-15 leading-normal">{t.deleteWarning}</p>
              {errorNote}
              <div className="flex flex-wrap gap-2">
                <Button variant="primary" size={44} pending={isPending} onClick={remove}>
                  {t.confirmDelete}
                </Button>
                <Button variant="outline" size={44} onClick={() => changeMode("viewing")}>
                  {t.keepQuestion}
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size={44} onClick={() => changeMode("editing")}>
                {t.edit}
              </Button>
              <Button variant="danger" size={44} onClick={() => changeMode("confirming_delete")}>
                {t.delete}
              </Button>
            </div>
          )}
        </div>
      ) : (
        <div className="flex flex-col items-start gap-3 border-t border-row-line pt-3">
          <p className="text-15 leading-normal text-ink-soft">{t.editorIntro}</p>
          <Button variant="outline" size={44} onClick={() => changeMode("editing")}>
            {t.addQuestion}
          </Button>
        </div>
      )}
    </section>
  );
}

function invalidMessage(form: FormData, t: Messages["practice"]): string {
  if (String(form.get("question") ?? "").trim() === "") return t.questionMissing;
  if (String(form.get("answer") ?? "").trim() === "") return t.answerMissing;
  return t.tooLong;
}
