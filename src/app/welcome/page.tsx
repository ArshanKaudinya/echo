import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getAccount } from "@/server/auth/session";
import { I18nProvider } from "@/i18n/i18n-provider";
import { getMessages } from "@/i18n/messages";
import { SignOutButton } from "@/components/sign-out-button";
import { Card } from "@/components/ui/card";
import { ToastProvider } from "@/components/ui/toast";
import { queryLanguage } from "../query-language";
import { ChooseRoleForm } from "./choose-role-form";

export const metadata: Metadata = { title: "Welcome" };

/** Someone who signed up with Google says once whether they teach or learn, in the language picked on sign-in. */
export default async function WelcomePage({ searchParams }: PageProps<"/welcome">) {
  const account = await getAccount();
  if (!account) redirect("/");
  if (account.role) redirect("/");
  const language = queryLanguage((await searchParams).lang);
  const { shell } = getMessages(language);

  return (
    <I18nProvider language={language}>
      <ToastProvider>
        <main lang={language} className="mx-auto grid w-full max-w-100 flex-1 content-center gap-8 px-4 py-10">
          <header className="flex items-center justify-between gap-4">
            <p className="font-serif text-30 font-semibold">{shell.appName}</p>
            <SignOutButton />
          </header>
          <section aria-labelledby="welcome-title" className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <h1 id="welcome-title" className="font-serif text-24 font-semibold">
                {shell.welcomeTitle(account.name)}
              </h1>
              <p className="text-17 leading-normal text-ink-soft">{shell.welcomeIntro}</p>
            </div>
            <Card padding={18}>
              <ChooseRoleForm />
            </Card>
          </section>
        </main>
      </ToastProvider>
    </I18nProvider>
  );
}
