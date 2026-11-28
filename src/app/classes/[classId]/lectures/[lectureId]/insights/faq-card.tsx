"use client";

import { useState, type FormEvent } from "react";
import { z } from "zod";
import { callApi, jsonRequest } from "@/app/call-api";
import { FaqResponse, type Faq } from "@/contracts/faqs";
import { card, primaryButton, secondaryButton, textInput } from "@/components/styles";
import { ActionError, useRefreshingAction } from "@/components/refreshing-action";

export function FaqCard({ faq }: { faq: Faq }) {
  const [isEditing, setIsEditing] = useState(false);
  const { isPending, error, run } = useRefreshingAction();

  function approve() {
    run(() => callApi(`/api/faqs/${faq.id}/approve`, { method: "POST" }, FaqResponse));
  }

  function remove() {
    if (!window.confirm("Delete this FAQ?")) return;
    run(() => callApi(`/api/faqs/${faq.id}`, { method: "DELETE" }, z.null()));
  }

  if (isEditing) return <EditFaqForm faq={faq} onDone={() => setIsEditing(false)} />;

  return (
    <article className={`${card} space-y-3`}>
      <p className="font-semibold">{faq.question}</p>
      <p>{faq.answer}</p>
      <p className="text-sm text-ink-soft">
        Asked by {faq.askedCount} {faq.askedCount === 1 ? "student" : "students"}
      </p>
      {faq.status === "approved" && (
        <p className="text-sm font-semibold text-accent-deep">Pinned to the Doubt Wall</p>
      )}
      <div className="flex flex-wrap gap-2">
        {faq.status === "draft" && (
          <button type="button" disabled={isPending} onClick={approve} className={`${primaryButton} min-h-11 px-5 text-sm`}>
            Approve
          </button>
        )}
        <button
          type="button"
          disabled={isPending}
          onClick={() => setIsEditing(true)}
          className={`${secondaryButton} min-h-11 px-4 text-sm`}
        >
          Edit
        </button>
        <button type="button" disabled={isPending} onClick={remove} className={`${secondaryButton} min-h-11 px-4 text-sm`}>
          Delete
        </button>
      </div>
      <ActionError message={error} />
    </article>
  );
}

function EditFaqForm({ faq, onDone }: { faq: Faq; onDone: () => void }) {
  const [question, setQuestion] = useState(faq.question);
  const [answer, setAnswer] = useState(faq.answer);
  const { isPending, error, run } = useRefreshingAction();

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    run(() => callApi(`/api/faqs/${faq.id}`, jsonRequest("PATCH", { question, answer }), FaqResponse), onDone);
  }

  return (
    <form onSubmit={save} className={`${card} space-y-3`}>
      <label className="block space-y-1">
        <span className="text-sm font-medium text-ink-soft">Question</span>
        <input
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          maxLength={500}
          required
          className={`${textInput} text-base`}
        />
      </label>
      <label className="block space-y-1">
        <span className="text-sm font-medium text-ink-soft">Answer</span>
        <textarea
          value={answer}
          onChange={(event) => setAnswer(event.target.value)}
          rows={4}
          maxLength={2000}
          required
          className="w-full rounded-xl border border-line bg-paper-raised px-4 py-3 text-ink focus:border-accent"
        />
      </label>
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={isPending || question.trim() === "" || answer.trim() === ""}
          className={`${primaryButton} min-h-11 flex-1`}
        >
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
