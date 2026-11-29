"use client";

import { useTransition } from "react";
import { signOut } from "@/app/auth-api";
import { useMessages } from "@/i18n/i18n-provider";
import { Button, type ButtonLook } from "./ui/button";

/** Ends this browser's session; a full page load drops every page cached for the account. */
export function useSignOut(): { signOut: () => void; isSigningOut: boolean } {
  const [isSigningOut, startTransition] = useTransition();
  return {
    isSigningOut,
    signOut: () =>
      startTransition(async () => {
        await signOut();
        window.location.assign(new URL("/", window.location.origin));
      }),
  };
}

export function SignOutButton({ look }: { look?: ButtonLook }) {
  const { account } = useMessages();
  const { signOut: signOutNow, isSigningOut } = useSignOut();
  return (
    <Button variant="quiet" size={36} {...look} pending={isSigningOut} onClick={signOutNow}>
      {account.signOut}
    </Button>
  );
}
