import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getAccount } from "@/server/auth/session";
import { getMessages } from "@/i18n/messages";
import { Card } from "@/components/ui/card";
import { ChooseRoleForm } from "./choose-role-form";

export const metadata: Metadata = { title: "Welcome" };

/** Someone who signed up with Google says once whether they teach or learn. */
export default async function WelcomePage() {
  const account = await getAccount();
  if (!account) redirect("/");
  if (account.role) redirect("/");
  const { shell } = getMessages("en");

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-100 flex-col justify-center gap-6 px-4 py-10">
      <header className="flex flex-col gap-2">
        <h1 className="font-serif text-30 font-semibold">{shell.welcomeTitle(account.name)}</h1>
        <p className="text-17 leading-normal text-ink-soft">{shell.welcomeIntro}</p>
      </header>
      <Card padding={18}>
        <ChooseRoleForm />
      </Card>
    </main>
  );
}
