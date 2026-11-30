"use client";

import { useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { z } from "zod";
import { callApi, jsonRequest } from "@/app/call-api";
import type { PracticeChange } from "@/contracts/enums";
import { PracticePutResponse, PracticeQuestion, type PracticePutRequest } from "@/contracts/teacher";
import { Button } from "@/components/ui/button";
import { SectionLabel } from "@/components/ui/section-label";
import { TextField } from "@/components/ui/text-field";
import { useMessages } from "@/i18n/i18n-provider";
import type { Messages } from "@/i18n/messages";

type Mode = "viewing" | "editing" | "choosing_change" | "confirming_delete";

type PracticeEditorProps = {
  lectureId: string;
  practice: PracticeQuestion | null;
  /** Students who tried the current question */
  triedCount: number;
  /** Shown under a saved question, e.g. `<PracticeSummary>` */
  children?: ReactNode;
};

/**
 * The lecture's one practice question: add, edit or delete it. Rewording a question students have tried asks whether
 * it is the same question (their tries stay) or a new one (they try again). Changes land through a page refresh.
 */
export function PracticeEditor({ lectureId, practice, triedCount, children }: PracticeEditorProps) {
  const { practice: t, teacherOverview: copy } = useMessages();
  const router = useRouter();
  const headingId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [mode, setMode] = useState<Mode>("viewing");
  const [error, setError] = useState<string | null>(null);
  const [savingChange, setSavingChange] = useState<PracticeChange | null>(null);
  const [isPending, startTransition] = useTransition();

  function changeMode(next: Mode) {
    setError(null);
    setMode(next);
  }

  function readForm(form: HTMLFormElement): PracticeQuestion | null {
    const data = new FormData(form);
    const request = PracticeQuestion.safeParse({ question: data.get("question"), answer: data.get("answer") });
    if (request.success) return request.data;
    setError(invalidMessage(data, t));
    return null;
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const question = readForm(event.currentTarget);
    if (!question) return;
    if (practice && triedCount > 0 && question.question !== practice.question) {
      changeMode("choosing_change");
      return;
    }
    save(question, "wording");
  }

  function choose(change: PracticeChange) {
    const question = formRef.current && readForm(formRef.current);
    if (question) save(question, change);
  }

  function save(question: PracticeQuestion, change: PracticeChange) {
    setError(null);
    setSavingChange(change);
    startTransition(async () => {
      const result = await callApi(
        `/api/lectures/${lectureId}/practice`,
        jsonRequest("PUT", { ...question, change } satisfies PracticePutRequest),
        PracticePutResponse,
      );
      setSavingChange(null);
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
    <section aria-labelledby={headingId} className="flex max-w-160 flex-col gap-3">
      <h2 id={headingId} className="sr-only">
        {t.editorHeading}
      </h2>
      {mode === "editing" || mode === "choosing_change" ? (
        <form ref={formRef} noValidate onSubmit={submit} className="flex max-w-140 flex-col gap-3">
          <TextField name="question" label={t.questionLabel} defaultValue={practice?.question} autoComplete="off" autoFocus />
          <TextField name="answer" label={t.teacherAnswerLabel} defaultValue={practice?.answer} autoComplete="off" />
          {mode === "choosing_change" ? (
            <div role="group" aria-labelledby={`${headingId}-change`} className="flex flex-col gap-2.5">
              <p id={`${headingId}-change`} className="text-15 leading-normal font-semibold">
                {copy.practiceChangeTitle(triedCount)}
              </p>
              {errorNote}
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size={44}
                  pending={savingChange === "wording"}
                  disabled={isPending}
                  onClick={() => choose("wording")}
                >
                  {copy.practiceKeepTries(triedCount)}
                </Button>
                <Button
                  variant="outline"
                  size={44}
                  pending={savingChange === "new_question"}
                  disabled={isPending}
                  onClick={() => choose("new_question")}
                >
                  {copy.practiceNewQuestion}
                </Button>
                <Button variant="quiet" size={44} onClick={() => changeMode("editing")}>
                  {t.cancel}
                </Button>
              </div>
            </div>
          ) : (
            <>
              {errorNote}
              <div className="flex flex-wrap gap-2">
                <Button type="submit" size={44} pending={isPending}>
                  {t.save}
                </Button>
                <Button variant="outline" size={44} onClick={() => changeMode("viewing")}>
                  {t.cancel}
                </Button>
              </div>
            </>
          )}
        </form>
      ) : practice ? (
        <div className="flex flex-col gap-3">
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
        <div className="flex flex-col items-start gap-3">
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
