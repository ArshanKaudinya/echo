import type { Metadata } from "next";
import Link from "next/link";
import { ClassCode } from "@/contracts/classes";
import type { AppLanguage } from "@/contracts/enums";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getMessages } from "@/i18n/messages";
import { viewerLanguage } from "@/i18n/viewer-language";
import { getSession, requireSession } from "@/server/auth/session";
import { listClasses } from "@/server/classes/classes";
import { JoinClassForm } from "../join-class-form";

export async function generateMetadata(): Promise<Metadata> {
  const language = await viewerLanguage(await getSession()).catch((): AppLanguage => "en");
  return { title: getMessages(language).settings.joinPageTitle };
}

/** First run lands here with no classes; a join link (`?code=`) prefills the code. */
export default async function JoinPage({ searchParams }: PageProps<"/join">) {
  const [{ code }, user] = await Promise.all([searchParams, requireSession()]);
  const [classes, language] = await Promise.all([listClasses(user), viewerLanguage(user)]);
  const { settings } = getMessages(language);
  const linkCode = ClassCode.safeParse(code);

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto flex max-w-110 flex-col gap-4 px-4 pt-10 pb-10">
        <Card padding={18} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="font-serif text-24 font-semibold">{settings.joinTitle}</h1>
            <p className="text-15 text-ink-soft">{settings.joinHint}</p>
          </div>
          <JoinClassForm defaultCode={linkCode.success ? linkCode.data : undefined} />
        </Card>
        {classes.length > 0 && (
          <Link href="/classes" className={buttonClass({ variant: "quiet", size: 44 })}>
            {settings.backToClasses}
          </Link>
        )}
      </div>
    </div>
  );
}
