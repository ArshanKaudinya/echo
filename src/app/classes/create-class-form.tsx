"use client";

import { useRouter } from "next/navigation";
import { useActionState } from "react";
import { ClassName, CreateClassResponse, type ClassSummary } from "@/contracts/classes";
import { card, primaryButton, textInput } from "@/components/styles";
import { callApi, jsonPost } from "@/app/call-api";

type CreateState = { created: ClassSummary | null; error: string | null; name: string };

const INITIAL_STATE: CreateState = { created: null, error: null, name: "" };

export function CreateClassForm() {
  const router = useRouter();

  async function create(_previous: CreateState, form: FormData): Promise<CreateState> {
    const name = String(form.get("name") ?? "");
    const result = await callApi("/api/classes", jsonPost({ name }), CreateClassResponse);
    if (!result.ok) return { created: null, error: result.failure.message, name };
    router.refresh();
    return { created: result.data.class, error: null, name: "" };
  }

  const [state, submit, isPending] = useActionState(create, INITIAL_STATE);

  return (
    <form action={submit} className={`${card} space-y-4`}>
      <h2 className="font-serif text-xl font-semibold">Create a class</h2>
      <div className="space-y-2">
        <label htmlFor="class-name" className="block font-medium">
          Class name
        </label>
        <input
          id="class-name"
          name="name"
          required
          maxLength={ClassName.maxLength ?? undefined}
          placeholder="e.g. Class 11 Chemistry"
          defaultValue={state.name}
          className={textInput}
        />
      </div>
      <button type="submit" disabled={isPending} className={`${primaryButton} w-full`}>
        {isPending ? "Creating…" : "Create class"}
      </button>
      {state.created && (
        <p role="status" className="rounded-xl bg-paper-deep px-4 py-3">
          Created {state.created.name}. Share this code with your students:{" "}
          <span className="font-mono text-lg font-semibold tracking-widest">{state.created.code}</span>
        </p>
      )}
      {state.error && (
        <p role="alert" className="rounded-xl bg-accent-soft px-4 py-3 text-danger">
          {state.error}
        </p>
      )}
    </form>
  );
}
