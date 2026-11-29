import type { Metadata } from "next";
import Link from "next/link";
import { ClassCode } from "@/contracts/classes";
import type { AppLanguage } from "@/contracts/enums";
import { classLabel } from "@/app/_shared/class-label";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getMessages } from "@/i18n/messages";
import { viewerLanguage } from "@/i18n/viewer-language";
import { getSession, requireSession } from "@/server/auth/session";
import { findClassPreviewByCode } from "@/server/classes/class-preview-by-code";
import { listClasses } from "@/server/classes/classes";
import { JoinClassForm } from "../join-class-form";
import { JoinInvitedClassButton } from "./join-invited-class-button";

export async function generateMetadata(): Promise<Metadata> {
  const language = await viewerLanguage(await getSession()).catch((): AppLanguage => "en");
  return { title: getMessages(language).settings.joinPageTitle };
}

/** First run lands here with no classes. A join link (`?code=`) names its class and asks for one confirmation. */
export default async function JoinPage({ searchParams }: PageProps<"/join">) {
  const [{ code }, user] = await Promise.all([searchParams, requireSession()]);
  const linkCode = ClassCode.safeParse(code);
  const [classes, language, invitedClass] = await Promise.all([
    listClasses(user),
    viewerLanguage(user),
    linkCode.success ? findClassPreviewByCode(linkCode.data) : null,
  ]);
  const { settings } = getMessages(language);

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto flex max-w-110 flex-col gap-4 px-4 pt-10 pb-10">
        <Card padding={18} className="flex flex-col gap-4">
          {linkCode.success && invitedClass ? (
            <>
              <div className="flex flex-col gap-1">
                <h1 className="font-serif text-24 leading-tight font-semibold">
                  {settings.joinInvitedTitle(classLabel(invitedClass))}
                </h1>
                <p className="text-15 text-ink-soft">{settings.joinInvitedTeacher(invitedClass.teacherName)}</p>
              </div>
              <JoinInvitedClassButton code={linkCode.data} />
              <Link href="/join" className={buttonClass({ variant: "quiet", size: 44 })}>
                {settings.joinDifferentCode}
              </Link>
            </>
          ) : (
            <>
              <div className="flex flex-col gap-1">
                <h1 className="font-serif text-24 font-semibold">{settings.joinTitle}</h1>
                <p className="text-15 text-ink-soft">{linkCode.success ? settings.joinNotFound : settings.joinHint}</p>
              </div>
              <JoinClassForm />
            </>
          )}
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
