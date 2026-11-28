import { redirect } from "next/navigation";
import type { ClassSummary } from "@/contracts/classes";
import { PersonName, type SessionUser } from "@/contracts/session";
import { getSession } from "@/server/auth/session";
import { listClasses } from "@/server/classes/classes";
import { checkHealth } from "@/server/health";
import { getMessages } from "@/i18n/messages";
import { DatabaseUnavailableNotice } from "@/components/database-unavailable-notice";
import { StatusBanner } from "@/components/status-banner/status-banner";
import { SignInForm } from "./sign-in-form";

export default async function HomePage() {
  const [user, health] = await Promise.all([getSession(), checkHealth()]);
  if (user) {
    const classList = await listClasses(user).catch((error: unknown) => {
      console.error("[home] could not list classes", error);
      return null;
    });
    if (classList) redirect(homePath(user, classList));
  }

  const { shell } = getMessages("en");

  return (
    <div className="flex min-h-dvh flex-col">
      <StatusBanner health={health} />
      <main className="mx-auto flex w-full max-w-100 flex-1 flex-col justify-center gap-8 px-4 py-10">
        <header className="flex flex-col gap-2">
          <p className="font-serif text-30 font-semibold">{shell.appName}</p>
          <h1 className="text-17 leading-normal text-ink-soft">{shell.tagline}</h1>
        </header>
        {user ? <DatabaseUnavailableNotice /> : <SignInForm nameMaxLength={PersonName.maxLength ?? undefined} />}
      </main>
    </div>
  );
}

function homePath(user: SessionUser, classList: ClassSummary[]): string {
  if (user.role === "student") return classList.length > 0 ? "/lectures" : "/join";
  const newestClass = classList[0];
  return newestClass ? `/teach/${newestClass.id}` : "/teach/new";
}
