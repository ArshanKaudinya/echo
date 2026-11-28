"use client";

import { useRouter } from "next/navigation";
import { useActionState } from "react";
import { JoinClassResponse } from "@/contracts/classes";
import { CLASS_CODE_LENGTH } from "@/contracts/enums";
import { card, primaryButton, textInput } from "@/components/styles";
import { callApi, jsonPost } from "@/app/call-api";
import { JOIN_CLASS_COPY } from "./join-class-copy";

type JoinState = { joinedName: string | null; error: string | null; code: string };

const INITIAL_STATE: JoinState = { joinedName: null, error: null, code: "" };

export function JoinClassForm() {
  const router = useRouter();

  async function join(_previous: JoinState, form: FormData): Promise<JoinState> {
    const code = String(form.get("code") ?? "");
    const result = await callApi("/api/classes/join", jsonPost({ code }), JoinClassResponse);
    if (!result.ok) {
      return { joinedName: null, error: result.failure.code === "not_found" ? JOIN_CLASS_COPY.codeNotFound : result.failure.message, code };
    }
    router.refresh();
    return { joinedName: result.data.class.name, error: null, code: "" };
  }

  const [state, submit, isPending] = useActionState(join, INITIAL_STATE);

  return (
    <form action={submit} className={`${card} space-y-4`}>
      <h2 className="font-serif text-xl font-semibold">Join a class</h2>
      <div className="space-y-2">
        <label htmlFor="class-code" className="block font-medium">
          Class code from your teacher
        </label>
        <input
          id="class-code"
          name="code"
          required
          minLength={CLASS_CODE_LENGTH}
          maxLength={CLASS_CODE_LENGTH}
          pattern={`[A-Za-z0-9]{${CLASS_CODE_LENGTH}}`}
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          defaultValue={state.code}
          className={`${textInput} text-center font-mono text-2xl tracking-[0.5em] uppercase`}
        />
      </div>
      <button type="submit" disabled={isPending} className={`${primaryButton} w-full`}>
        {isPending ? "Joining…" : "Join class"}
      </button>
      {state.joinedName && (
        <p role="status" className="rounded-xl bg-paper-deep px-4 py-3">
          {JOIN_CLASS_COPY.joined(state.joinedName)}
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
