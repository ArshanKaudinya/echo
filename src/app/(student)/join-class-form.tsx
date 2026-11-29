"use client";

import { useId, type FormEvent } from "react";
import { CLASS_CODE_LENGTH } from "@/contracts/enums";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";
import { useMessages } from "@/i18n/i18n-provider";
import { useJoinClass } from "./use-join-class";

export function JoinClassForm() {
  const { settings } = useMessages();
  const errorId = useId();
  const { join, error, isPending } = useJoinClass();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    join(new FormData(event.currentTarget).get("code"));
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-2">
      <div className="flex items-end gap-2">
        <TextField
          label={settings.joinCodeLabel}
          name="code"
          className="flex-1"
          maxLength={CLASS_CODE_LENGTH}
          autoCapitalize="characters"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          inputMode="text"
          aria-invalid={error !== null}
          aria-describedby={error ? errorId : undefined}
          onChange={(event) => {
            event.currentTarget.value = event.currentTarget.value.toUpperCase();
          }}
        />
        <Button type="submit" variant="primary" size={48} pending={isPending}>
          {settings.joinSubmit}
        </Button>
      </div>
      {error && (
        <p id={errorId} role="alert" className="text-14 text-danger">
          {error}
        </p>
      )}
    </form>
  );
}
