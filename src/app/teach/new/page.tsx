import Link from "next/link";
import { redirect } from "next/navigation";
import { Card } from "@/components/ui/card";
import { SignOutButton } from "@/components/sign-out-button";
import { getMessages } from "@/i18n/messages";
import { viewerLanguage } from "@/i18n/viewer-language";
import { requireSession } from "@/server/auth/session";
import { listClasses } from "@/server/classes/classes";
import { CreateClassForm } from "./create-class-form";

export default async function Page() {
  const user = await requireSession();
  if (user.role !== "teacher") redirect("/");

  const [classes, language] = await Promise.all([listClasses(user), viewerLanguage(user)]);
  const { teacher: t } = getMessages(language);
  const [newestClass] = classes;

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col">
      <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-line bg-surface pr-3 pl-4.5 sm:h-15 sm:px-5">
        <p className="truncate font-serif text-21 font-semibold sm:text-20">{user.name}</p>
        <SignOutButton role="teacher" />
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex max-w-120 flex-col gap-4 px-4 pt-8 pb-12 sm:pt-16">
          <Card padding={18} className="flex flex-col gap-5">
            <h1 className="font-serif text-24 leading-8 font-semibold">{t.createClass}</h1>
            <CreateClassForm />
          </Card>
          {newestClass && (
            <Link href={`/teach/${newestClass.id}`} className="self-center py-3 text-15 font-semibold">
              {t.backToClasses}
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
