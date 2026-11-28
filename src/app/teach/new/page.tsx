import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AccountMenu } from "@/components/account-menu";
import { AppHeader } from "@/components/app-header";
import { Card } from "@/components/ui/card";
import { cx } from "@/components/ui/cx";
import { getMessages } from "@/i18n/messages";
import { viewerLanguage } from "@/i18n/viewer-language";
import { requireSession } from "@/server/auth/session";
import { listClasses } from "@/server/classes/classes";
import { CreateClassForm } from "./create-class-form";

export const metadata: Metadata = { title: getMessages("en").teacherHome.newClass };

export default async function NewClassPage() {
  const user = await requireSession();
  if (user.role !== "teacher") redirect("/");

  const [classes, language] = await Promise.all([listClasses(user), viewerLanguage(user)]);
  const { teacher: t, teacherHome } = getMessages(language);
  const firstClass = classes.length === 0;
  const steps = [teacherHome.stepCreate, teacherHome.stepShare, teacherHome.stepRecord];

  return (
    <>
      <AppHeader language={language} homeHref="/teach" account={<AccountMenu name={user.name} role="teacher" />} />
      <main className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex max-w-120 flex-col gap-6 px-4 pt-8 pb-12 sm:pt-14">
          {firstClass && (
            <section aria-labelledby="welcome" className="flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <h1 id="welcome" className="font-serif text-28 leading-9 font-semibold">
                  {teacherHome.welcomeTitle}
                </h1>
                <p className="text-16 leading-normal text-ink-soft">{teacherHome.welcomeBody}</p>
              </div>
              <ol className="flex flex-col gap-2.5">
                {steps.map((step, index) => (
                  <li key={step} className="flex items-center gap-3 text-15 font-medium">
                    <span
                      aria-hidden="true"
                      className={cx(
                        "grid size-7 shrink-0 place-items-center rounded-pill font-mono text-13 font-semibold",
                        index === 0 ? "bg-highlight-strong" : "bg-track text-ink-soft",
                      )}
                    >
                      {index + 1}
                    </span>
                    {step}
                  </li>
                ))}
              </ol>
            </section>
          )}
          <Card padding={18} className="flex flex-col gap-5">
            {firstClass ? (
              <h2 className="font-serif text-22 leading-7 font-semibold">{t.createClass}</h2>
            ) : (
              <h1 className="font-serif text-24 leading-8 font-semibold">{t.createClass}</h1>
            )}
            <CreateClassForm />
          </Card>
          {!firstClass && (
            <Link href="/teach" className="self-center py-3 text-15 font-semibold underline">
              {t.backToClasses}
            </Link>
          )}
        </div>
      </main>
    </>
  );
}
