"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { z } from "zod";
import { callApi } from "@/app/call-api";
import type { Role } from "@/contracts/enums";
import { useMessages } from "@/i18n/i18n-provider";
import { Button, type ButtonLook } from "./ui/button";
import { Sheet } from "./ui/sheet";

type SignOutSheetProps = { open: boolean; onOpenChange: (open: boolean) => void; role: Role };

/** Sign-in has no password, so the confirmation says what signing out costs before it happens. */
export function SignOutSheet({ open, onOpenChange, role }: SignOutSheetProps) {
  const { account } = useMessages();
  const router = useRouter();
  const titleId = useId();
  const [isPending, startTransition] = useTransition();

  function signOut() {
    startTransition(async () => {
      const result = await callApi("/api/session", { method: "DELETE" }, z.null());
      if (!result.ok) return;
      router.replace("/");
      router.refresh();
    });
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange} labelledBy={titleId} maxHeight="80vh" closeLabel={account.close}>
      <div className="flex flex-col gap-4 px-5 pt-2 pb-6">
        <h2 id={titleId} className="font-serif text-20 font-semibold">
          {account.signOutTitle}
        </h2>
        <p className="text-15 leading-normal text-ink-soft">
          {role === "teacher" ? account.signOutWarningTeacher : account.signOutWarningStudent}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" size={48} pending={isPending} onClick={signOut}>
            {account.signOutConfirm}
          </Button>
          <Button variant="outline" size={48} onClick={() => onOpenChange(false)}>
            {account.signOutCancel}
          </Button>
        </div>
      </div>
    </Sheet>
  );
}

export function SignOutButton({ role, look }: { role: Role; look?: ButtonLook }) {
  const { account } = useMessages();
  const [confirming, setConfirming] = useState(false);

  return (
    <>
      <Button variant="quiet" size={36} {...look} onClick={() => setConfirming(true)}>
        {account.signOut}
      </Button>
      <SignOutSheet open={confirming} onOpenChange={setConfirming} role={role} />
    </>
  );
}
