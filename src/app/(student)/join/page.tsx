import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getMessages } from "@/i18n/messages";
import { viewerLanguage } from "@/i18n/viewer-language";
import { requireSession } from "@/server/auth/session";
import { listClasses } from "@/server/classes/classes";
import { JoinAndOpenLectures } from "./join-and-open-lectures";

/** First run lands here with no classes; students who already have one can still join another. */
export default async function JoinPage() {
  const user = await requireSession();
  const [classes, language] = await Promise.all([listClasses(user), viewerLanguage(user)]);
  const { settings } = getMessages(language);

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto flex max-w-110 flex-col gap-4 px-4 pt-10 pb-10">
        <Card padding={18} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="font-serif text-24 font-semibold">{settings.joinTitle}</h1>
            <p className="text-15 text-ink-soft">{settings.joinHint}</p>
          </div>
          <JoinAndOpenLectures />
        </Card>
        {classes.length > 0 && (
          <Link href="/lectures" className={buttonClass({ variant: "quiet", size: 44 })}>
            {settings.goToLectures}
          </Link>
        )}
      </div>
    </div>
  );
}
