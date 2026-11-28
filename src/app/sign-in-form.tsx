"use client";

import { useRouter } from "next/navigation";
import { useActionState, useState } from "react";
import { SignInResponse } from "@/contracts/session";
import type { Role } from "@/contracts/enums";
import { callApi, jsonPost } from "@/app/call-api";
import { useMessages } from "@/i18n/i18n-provider";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { TextField } from "@/components/ui/text-field";

type SignInState = { error: string | null; name: string };

const INITIAL_STATE: SignInState = { error: null, name: "" };

/** Tailwind's `sm`: from here a student lands on a lecture beside the list rather than on the list alone. */
const WIDE_SCREEN_QUERY = "(min-width: 40rem)";

export function SignInForm({ nameMaxLength }: { nameMaxLength: number | undefined }) {
  const { shell } = useMessages();
  const router = useRouter();
  const [role, setRole] = useState<Role>("student");

  async function signIn(_previous: SignInState, form: FormData): Promise<SignInState> {
    const name = String(form.get("name") ?? "");
    const result = await callApi("/api/session", jsonPost({ name, role: form.get("role") }), SignInResponse);
    if (!result.ok) return { name, error: result.failure.message };

    if (result.data.user.role === "student" && window.matchMedia(WIDE_SCREEN_QUERY).matches) {
      router.replace("/lectures?open=continue");
    } else {
      router.refresh();
    }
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
      {state.error && (
        <p role="alert" className="text-14 leading-normal text-danger">
          {state.error}
        </p>
      )}
      <Button type="submit" variant="primary" size={48} pending={isPending}>
        {shell.signIn}
      </Button>
    </form>
  );
}
