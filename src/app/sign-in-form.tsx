"use client";

import { useRouter } from "next/navigation";
import { useActionState, useId, useRef, useState } from "react";
import type { Role } from "@/contracts/enums";
import { useLanguage, useMessages } from "@/i18n/i18n-provider";
import type { Messages } from "@/i18n/messages";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { TextField } from "@/components/ui/text-field";
import { signInWithEmail, signUpWithEmail, type AuthFailure } from "./auth-api";

export type SignInMode = "sign_in" | "create_account";

type CredentialField = "email" | "password";

type Failure = { message: string; field: CredentialField | null };

/** A failure belongs to the mode it was submitted in, so switching modes hides it. */
type FormState = { failure: (Failure & { mode: SignInMode }) | null; name: string; email: string };

const INITIAL_STATE: FormState = { failure: null, name: "", email: "" };

type SignInFormProps = {
  nameMaxLength: number | undefined;
  minPasswordLength: number;
  /** Where to go after signing in; already checked by `safeNextPath`. */
  next: string | null;
};

function describeFailure(failure: AuthFailure, shell: Messages["shell"], minPasswordLength: number): Failure {
  switch (failure) {
    case "wrong_credentials":
      return { message: shell.wrongCredentials, field: "password" };
    case "email_taken":
      return { message: shell.emailTaken, field: "email" };
    case "weak_password":
      return { message: shell.passwordTooShort(minPasswordLength), field: "password" };
    case "invalid_email":
      return { message: shell.invalidEmail, field: "email" };
    case "too_many_attempts":
      return { message: shell.tooManyAttempts, field: null };
    case "unreachable":
      return { message: shell.unreachable, field: null };
    case "unexpected":
      return { message: shell.signInFailed, field: null };
  }
}

export function SignInForm({ nameMaxLength, minPasswordLength, next }: SignInFormProps) {
  const { shell } = useMessages();
  const appLanguage = useLanguage();
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [mode, setMode] = useState<SignInMode>(next?.startsWith("/join") ? "create_account" : "sign_in");
  const [passwordShown, setPasswordShown] = useState(false);
  const [role, setRole] = useState<Role>("student");
  const passwordHintId = useId();
  const errorId = useId();

  async function submit(_previous: FormState, form: FormData): Promise<FormState> {
    const name = String(form.get("name") ?? "");
    const email = String(form.get("email") ?? "");
    const password = String(form.get("password") ?? "");
    const result =
      mode === "create_account"
        ? await signUpWithEmail({ name, email, password, role, appLanguage })
        : await signInWithEmail({ email, password });
    if (!result.ok) {
      const failure = describeFailure(result.failure, shell, minPasswordLength);
      if (failure.field) formRef.current?.querySelector<HTMLInputElement>(`input[name="${failure.field}"]`)?.focus();
      return { name, email, failure: { ...failure, mode } };
    }

    router.replace(next ?? "/");
    router.refresh();
    return { name, email, failure: null };
  }

  // React resets the form after each action, so the submitted values come back as defaults.
  const [state, formAction, isPending] = useActionState(submit, INITIAL_STATE);

  const creating = mode === "create_account";
  const failure = state.failure?.mode === mode ? state.failure : null;

  function describedBy(field: CredentialField, hintId?: string): string | undefined {
    const ids = [hintId, failure?.field === field ? errorId : undefined].filter(Boolean);
    return ids.length > 0 ? ids.join(" ") : undefined;
  }

  return (
    <div className="flex flex-col gap-5">
      <SegmentedControl
        legend={shell.accountModeLegend}
        hideLegend
        name="mode"
        layout="fill"
        options={[
          { value: "sign_in", label: shell.signInTab },
          { value: "create_account", label: shell.createAccountTab },
        ]}
        value={mode}
        onChange={setMode}
      />
      <form ref={formRef} action={formAction} className="flex flex-col gap-5">
        {creating && (
          <TextField
            label={shell.nameLabel}
            name="name"
            required
            autoComplete="name"
            maxLength={nameMaxLength}
            defaultValue={state.name}
          />
        )}
        <TextField
          label={shell.emailLabel}
          name="email"
          type="email"
          required
          autoComplete="email"
          defaultValue={state.email}
          aria-invalid={failure?.field === "email" || undefined}
          aria-describedby={describedBy("email")}
        />
        <div className="relative flex flex-col gap-1.5">
          <TextField
            label={shell.passwordLabel}
            name="password"
            type={passwordShown ? "text" : "password"}
            required
            minLength={creating ? minPasswordLength : undefined}
            autoComplete={creating ? "new-password" : "current-password"}
            aria-invalid={failure?.field === "password" || undefined}
            aria-describedby={describedBy("password", creating ? passwordHintId : undefined)}
          />
          <button
            type="button"
            aria-pressed={passwordShown}
            onClick={() => setPasswordShown((shown) => !shown)}
            className="absolute -top-2.75 right-0 h-11 px-1 text-14 font-semibold text-ink-soft underline-offset-2 hover:text-ink hover:underline"
          >
            {passwordShown ? shell.hidePassword : shell.showPassword}
          </button>
          {creating && (
            <p id={passwordHintId} className="text-13 leading-normal text-ink-soft">
              {shell.passwordHint(minPasswordLength)}
            </p>
          )}
        </div>
        {creating && (
          <div className="flex flex-col gap-2">
            <SegmentedControl
              legend={shell.roleLegend}
              name="role"
              layout="fill"
              options={[
                { value: "teacher", label: shell.roleTeacher },
                { value: "student", label: shell.roleStudent },
              ]}
              value={role}
              onChange={setRole}
            />
            <p className="text-14 leading-normal text-ink-soft">
              {role === "teacher" ? shell.roleHintTeacher : shell.roleHintStudent}
            </p>
          </div>
        )}
        {failure && (
          <p id={errorId} role="alert" className="text-14 leading-normal text-danger">
            {failure.message}
          </p>
        )}
        <Button type="submit" variant="primary" size={48} pending={isPending}>
          {creating ? shell.createAccountSubmit : shell.signInSubmit}
        </Button>
      </form>
    </div>
  );
}
