"use client";

import { useRouter } from "next/navigation";
import { useActionState, useId, useState, useTransition } from "react";
import type { Role } from "@/contracts/enums";
import { useLanguage, useMessages } from "@/i18n/i18n-provider";
import type { Messages } from "@/i18n/messages";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { TextField } from "@/components/ui/text-field";
import { signInWithEmail, signUpWithEmail, startGoogleSignIn, type AuthFailure } from "./auth-api";

export type SignInMode = "sign_in" | "create_account";

type FormState = { error: string | null; name: string; email: string };

const INITIAL_STATE: FormState = { error: null, name: "", email: "" };

type SignInFormProps = {
  nameMaxLength: number | undefined;
  minPasswordLength: number;
  googleEnabled: boolean;
  /** Where to go after signing in; already checked by `safeNextPath`. */
  next: string | null;
};

function failureMessage(failure: AuthFailure, shell: Messages["shell"], minPasswordLength: number): string {
  switch (failure) {
    case "wrong_credentials":
      return shell.wrongCredentials;
    case "email_taken":
      return shell.emailTaken;
    case "weak_password":
      return shell.passwordTooShort(minPasswordLength);
    case "invalid_email":
      return shell.invalidEmail;
    case "too_many_attempts":
      return shell.tooManyAttempts;
    case "unreachable":
      return shell.unreachable;
    case "unexpected":
      return shell.signInFailed;
  }
}

export function SignInForm({ nameMaxLength, minPasswordLength, googleEnabled, next }: SignInFormProps) {
  const { shell } = useMessages();
  const appLanguage = useLanguage();
  const router = useRouter();
  const [mode, setMode] = useState<SignInMode>("sign_in");
  const [role, setRole] = useState<Role>("student");
  const [googleError, setGoogleError] = useState<string | null>(null);
  const [isStartingGoogle, startGoogle] = useTransition();
  const passwordHintId = useId();

  async function submit(_previous: FormState, form: FormData): Promise<FormState> {
    const name = String(form.get("name") ?? "");
    const email = String(form.get("email") ?? "");
    const password = String(form.get("password") ?? "");
    const result =
      mode === "create_account"
        ? await signUpWithEmail({ name, email, password, role, appLanguage })
        : await signInWithEmail({ email, password });
    if (!result.ok) return { name, email, error: failureMessage(result.failure, shell, minPasswordLength) };

    router.replace(next ?? "/");
    router.refresh();
    return { name, email, error: null };
  }

  // React resets the form after each action, so the submitted values come back as defaults.
  const [state, formAction, isPending] = useActionState(submit, INITIAL_STATE);

  function continueWithGoogle() {
    setGoogleError(null);
    startGoogle(async () => {
      const started = await startGoogleSignIn(next ?? "/");
      if (!started.ok) {
        setGoogleError(failureMessage(started.failure, shell, minPasswordLength));
        return;
      }
      window.location.assign(started.data.url);
    });
  }

  const creating = mode === "create_account";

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
      {googleEnabled && (
        <>
          <Button variant="outline" size={48} pending={isStartingGoogle} onClick={continueWithGoogle}>
            {shell.continueWithGoogle}
          </Button>
          {googleError && (
            <p role="alert" className="text-14 leading-normal text-danger">
              {googleError}
            </p>
          )}
          <p className="flex items-center gap-3 text-13 text-ink-faint before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">
            {shell.orWithEmail}
          </p>
        </>
      )}
      <form action={formAction} className="flex flex-col gap-5">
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
        />
        <div className="flex flex-col gap-1.5">
          <TextField
            label={shell.passwordLabel}
            name="password"
            type="password"
            required
            minLength={creating ? minPasswordLength : undefined}
            autoComplete={creating ? "new-password" : "current-password"}
            aria-describedby={creating ? passwordHintId : undefined}
          />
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
        {state.error && (
          <p role="alert" className="text-14 leading-normal text-danger">
            {state.error}
          </p>
        )}
        <Button type="submit" variant="primary" size={48} pending={isPending}>
          {creating ? shell.createAccountSubmit : shell.signInSubmit}
        </Button>
      </form>
    </div>
  );
}
