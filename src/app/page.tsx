import { redirect } from "next/navigation";
import type { Role } from "@/contracts/enums";
import { PersonName } from "@/contracts/session";
import { getSession } from "@/server/auth/session";
import { listClasses } from "@/server/classes/classes";
import { checkHealth } from "@/server/health";
import { getMessages } from "@/i18n/messages";
import { DatabaseUnavailableNotice } from "@/components/database-unavailable-notice";
import { StatusBanner } from "@/components/status-banner/status-banner";
import { Card } from "@/components/ui/card";
import { SectionLabel } from "@/components/ui/section-label";
import { safeNextPath } from "./safe-next-path";
import { SignInForm } from "./sign-in-form";

export default async function SignInPage({ searchParams }: PageProps<"/">) {
  const query = await searchParams;
  const next = safeNextPath(query.next);
  const [user, health] = await Promise.all([getSession(), checkHealth()]);
  if (user) {
    if (user.role === "student" && next) redirect(next);
    const classList = await listClasses(user).catch((error: unknown) => {
      console.error("[home] could not list classes", error);
      return null;
    });
    if (classList) redirect(homePath(user.role, classList.length > 0));
  }

  const { shell } = getMessages("en");
  const steps = [shell.howItWorksRecord, shell.howItWorksShare, shell.howItWorksReplay];

  return (
    <div className="flex min-h-dvh flex-col">
      <StatusBanner health={health} />
      <main className="mx-auto grid w-full max-w-100 flex-1 content-center gap-8 px-4 py-10 lg:max-w-240 lg:grid-cols-2 lg:gap-x-20">
        <header className="flex flex-col gap-2 lg:self-end">
          <h1 className="font-serif text-30 font-semibold">{shell.appName}</h1>
          <p className="text-17 leading-normal text-ink-soft lg:text-20">{shell.tagline}</p>
        </header>

        <div className="flex flex-col gap-4 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-center">
          {query.expired === "1" && !user && (
            <p role="status" className="rounded-menu bg-track px-4 py-3.5 text-14 leading-normal text-ink">
              {shell.sessionExpired}
            </p>
          )}
          {user ? (
            <DatabaseUnavailableNotice />
          ) : (
            <Card padding={18}>
              <SignInForm nameMaxLength={PersonName.maxLength ?? undefined} next={next} />
            </Card>
          )}
        </div>

        <section aria-labelledby="how-it-works" className="flex flex-col gap-3 lg:self-start">
          <SectionLabel level={2} id="how-it-works">
            {shell.howItWorksTitle}
          </SectionLabel>
          <ol className="flex flex-col gap-3">
            {steps.map((step, index) => (
              <li key={step} className="flex gap-3">
                <span
                  aria-hidden
                  className="flex size-7 shrink-0 items-center justify-center rounded-pill bg-track font-mono text-12 font-semibold text-ink"
                >
                  {index + 1}
                </span>
                <p className="pt-0.5 text-15 leading-normal text-ink-soft">{step}</p>
              </li>
            ))}
          </ol>
        </section>
      </main>
    </div>
  );
}

function homePath(role: Role, hasClasses: boolean): string {
  if (role === "student") return hasClasses ? "/classes" : "/join";
  return hasClasses ? "/teach" : "/teach/new";
}
