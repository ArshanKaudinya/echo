"use client";

import { useRouter } from "next/navigation";
import { useActionState, useState } from "react";
import { SignInResponse } from "@/contracts/session";
import type { Role } from "@/contracts/enums";
import { callApi, jsonPost } from "@/app/call-api";
import { useLanguage, useMessages } from "@/i18n/i18n-provider";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { TextField } from "@/components/ui/text-field";

type SignInState = { error: string | null; name: string };

const INITIAL_STATE: SignInState = { error: null, name: "" };

type SignInFormProps = {
  nameMaxLength: number | undefined;
  /** A student goes here after signing in; already checked by `safeNextPath`. */
  next: string | null;
};

export function SignInForm({ nameMaxLength, next }: SignInFormProps) {
  const { shell } = useMessages();
  const appLanguage = useLanguage();
  const router = useRouter();
  const [role, setRole] = useState<Role>("student");

  async function signIn(_previous: SignInState, form: FormData): Promise<SignInState> {
    const name = String(form.get("name") ?? "");
    const result = await callApi("/api/session", jsonPost({ name, role: form.get("role"), appLanguage }), SignInResponse);
    if (!result.ok) return { name, error: result.failure.message };

    router.replace(result.data.user.role === "student" && next ? next : "/");
    router.refresh();
    return { name, error: null };
  }

  // React resets the form after each action, so the submitted name comes back as the default.
  const [state, submit, isPending] = useActionState(signIn, INITIAL_STATE);

  return (
    <form action={submit} className="flex flex-col gap-5">
      <TextField
        label={shell.nameLabel}
        name="name"
        required
        autoComplete="name"
        maxLength={nameMaxLength}
        defaultValue={state.name}
      />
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
      {state.error && (
        <p role="alert" className="text-14 leading-normal text-danger">
          {state.error}
        </p>
      )}
      <Button type="submit" variant="primary" size={48} pending={isPending}>
        {shell.signIn}
      </Button>
      <p className="text-13 leading-normal text-ink-faint">{shell.noPasswordNote}</p>
    </form>
  );
}
