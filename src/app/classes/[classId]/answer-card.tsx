"use client";

import { useState, type FormEvent } from "react";
import { callApi, jsonRequest } from "@/app/call-api";
import { CorrectAnswerResponse, type ReviewedQuestion } from "@/contracts/questions";
import { card, primaryButton, secondaryButton } from "@/components/styles";
import { formatClock } from "@/app/_shared/format";
import { ActionError, useRefreshingAction } from "@/components/refreshing-action";

/** One answer Echo gave, for the teacher to check and correct. `lectureId` names the lecture being reviewed, if any. */
export function AnswerCard({ question, lectureId }: { question: ReviewedQuestion; lectureId: string | null }) {
  const [isEditing, setIsEditing] = useState(false);
  const isCorrected = question.teacherAnswer !== null;

  return (
    <article className={`${card} space-y-3`}>
      <div className="flex items-start justify-between gap-3">
        <p className="font-semibold">“{question.finalText}”</p>
        {isCorrected && (
          <span className="shrink-0 rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent-deep">
            Corrected
          </span>
        )}
      </div>

      {isEditing ? (
        <EditAnswerForm question={question} onDone={() => setIsEditing(false)} />
      ) : (
        <>
          <AnswerText question={question} />
          <ReferenceChips question={question} lectureId={lectureId} />
          <button type="button" onClick={() => setIsEditing(true)} className={`${secondaryButton} min-h-11 px-4 text-sm`}>
            Edit answer
          </button>
        </>
      )}
    </article>
  );
}

function AnswerText({ question }: { question: ReviewedQuestion }) {
  if (question.teacherAnswer !== null) {
    return (
      <div className="space-y-1">
        <p>{question.teacherAnswer}</p>
        {question.answer && <p className="text-sm text-ink-soft">Echo said: {question.answer}</p>}
      </div>
    );
  }
  if (question.notCovered) {
    return question.answer ? (
      <div className="space-y-1">
        <p className="text-sm font-medium text-ink-soft">Textbook answer</p>
        <p>{question.answer}</p>
      </div>
    ) : (
      <p className="text-ink-soft">Not covered in class, and the student didn&apos;t ask for a textbook answer.</p>
    );
  }
  return <p>{question.answer}</p>;
}

function ReferenceChips({ question, lectureId }: { question: ReviewedQuestion; lectureId: string | null }) {
  if (question.references.length === 0) return null;
  return (
    <ul aria-label="Parts of the lecture Echo used" className="flex flex-wrap gap-2">
      {question.references.map((reference) => (
        <li
          key={reference.segmentId}
          className="rounded-full border border-line bg-paper px-3 py-1 font-mono text-sm tabular-nums text-ink-soft"
        >
          {reference.lectureId === lectureId
            ? formatClock(reference.startMs)
            : `${reference.lectureTopic} · ${formatClock(reference.startMs)}`}
        </li>
      ))}
    </ul>
  );
}

function EditAnswerForm({ question, onDone }: { question: ReviewedQuestion; onDone: () => void }) {
  const [text, setText] = useState(question.teacherAnswer ?? question.answer ?? "");
  const { isPending, error, run } = useRefreshingAction();
  const fieldId = `teacher-answer-${question.id}`;

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    run(
      () =>
        callApi(
          `/api/questions/${question.id}/teacher-answer`,
          jsonRequest("PUT", { teacherAnswer: text }),
          CorrectAnswerResponse,
        ),
      onDone,
    );
  }

  return (
    <form onSubmit={save} className="space-y-3">
      <label htmlFor={fieldId} className="sr-only">
        Your answer
      </label>
      <textarea
        id={fieldId}
        value={text}
        onChange={(event) => setText(event.target.value)}
        rows={4}
        maxLength={2000}
        required
        autoFocus
        aria-describedby={`${fieldId}-help`}
        className="w-full rounded-xl border border-line bg-paper-raised px-4 py-3 text-ink focus:border-accent"
      />
      <p id={`${fieldId}-help`} className="text-sm text-ink-soft">
        Echo will use your answer for similar questions.
      </p>
      <div className="flex gap-2">
        <button type="submit" disabled={isPending || text.trim() === ""} className={`${primaryButton} min-h-11 flex-1`}>
          {isPending ? "Saving…" : "Save"}
        </button>
        <button type="button" disabled={isPending} onClick={onDone} className={`${secondaryButton} min-h-11 flex-1`}>
          Cancel
        </button>
      </div>
      <ActionError message={error} />
    </form>
  );
}
