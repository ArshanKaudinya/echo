"use client";

import { useState } from "react";
import type { Role } from "@/contracts/enums";
import { useMessages } from "@/i18n/i18n-provider";
import { SignOutSheet } from "./sign-out-button";
import { MenuButton, type MenuItem } from "./ui/menu";

type AccountMenuProps = { name: string; role: Role; settingsHref?: string };

export function AccountMenu({ name, role, settingsHref }: AccountMenuProps) {
  const { account, shell } = useMessages();
  const [confirmingSignOut, setConfirmingSignOut] = useState(false);
  const roleLabel: Record<Role, string> = { teacher: shell.roleTeacher, student: shell.roleStudent };
  const initial = Array.from(name.trim())[0]?.toLocaleUpperCase();

  const items: MenuItem[] = [
    ...(settingsHref ? [{ kind: "link", label: shell.settings, href: settingsHref } as const] : []),
    { kind: "action", label: account.signOut, onSelect: () => setConfirmingSignOut(true) },
  ];

  return (
    <>
      <MenuButton
        label={account.accountMenuLabel(name)}
        align="end"
        items={items}
        trigger={
          <>
            <span
              aria-hidden="true"
              className="grid size-9 shrink-0 place-items-center rounded-pill bg-ink text-15 font-semibold text-canvas"
            >
              {initial}
            </span>
            <span className="hidden max-w-40 truncate pr-2 text-14 font-medium lg:block">{name}</span>
          </>
        }
        header={
          <>
            <p className="truncate text-15 font-semibold text-ink">{name}</p>
            <p className="text-13 text-ink-soft">{roleLabel[role]}</p>
          </>
        }
      />
      <SignOutSheet open={confirmingSignOut} onOpenChange={setConfirmingSignOut} role={role} />
    </>
  );
}
