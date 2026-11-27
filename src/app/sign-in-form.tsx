"use client";

import { useRouter } from "next/navigation";
import { useActionState } from "react";
import type { ApiError } from "@/contracts/common";
import { ROLES, type Role } from "@/contracts/enums";
import { card, primaryButton, textInput } from "@/components/styles";

const ROLE_LABELS: Record<Role, string> = { teacher: "Teacher", student: "Student" };
const UNREACHABLE_MESSAGE = "Couldn't reach Echo. Check your connection and try again.";

type SignInState = { error: string | null; name: string; role: string };

const INITIAL_STATE: SignInState = { error: null, name: "", role: "" };

export function SignInForm({ nameMaxLength }: { nameMaxLength: number | undefined }) {
  const router = useRouter();

  async function signIn(_previous: SignInState, form: FormData): Promise<SignInState> {
    const submitted = { name: String(form.get("name") ?? ""), role: String(form.get("role") ?? "") };
    const response = await fetch("/api/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(submitted),
    }).catch(() => null);

    if (!response) return { ...submitted, error: UNREACHABLE_MESSAGE };
    if (!response.ok) return { ...submitted, error: await readErrorMessage(response) };

    router.replace("/classes");
    router.refresh();
    return { ...submitted, error: null };
  }

  // React resets the form after each action, so the submitted values come back as defaults.
  const [state, submit, isPending] = useActionState(signIn, INITIAL_STATE);

  return (
    <form action={submit} className={`${card} space-y-6`}>
      <div className="space-y-2">
        <label htmlFor="name" className="block font-semibold">
          Your name
        </label>
        <input
          id="name"
          name="name"
          required
          autoComplete="name"
          maxLength={nameMaxLength}
          defaultValue={state.name}
          className={textInput}
        />
      </div>

      <fieldset className="space-y-2">
        <legend className="mb-2 font-semibold">I am a</legend>
        <div className="grid grid-cols-2 gap-3">
          {ROLES.map((role) => (
            <label
              key={role}
              className="flex min-h-14 cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-line bg-paper px-3 text-lg font-medium has-checked:border-accent has-checked:bg-accent-soft has-focus-visible:outline-3 has-focus-visible:outline-accent"
            >
              <input
                type="radio"
                name="role"
                value={role}
                required
                defaultChecked={state.role === role}
                className="sr-only"
              />
              {ROLE_LABELS[role]}
            </label>
          ))}
        </div>
      </fieldset>

      {state.error && (
        <p role="alert" className="rounded-xl bg-accent-soft px-4 py-3 text-danger">
          {state.error}
        </p>
      )}

      <button type="submit" disabled={isPending} className={`${primaryButton} w-full`}>
        {isPending ? "Signing in…" : "Continue"}
      </button>
    </form>
  );
}

async function readErrorMessage(response: Response): Promise<string> {
  const body = (await response.json().catch(() => null)) as Partial<ApiError> | null;
  return body?.error?.message ?? UNREACHABLE_MESSAGE;
}
