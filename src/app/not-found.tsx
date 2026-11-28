import Link from "next/link";
import { getSession } from "@/server/auth/session";
import { getMessages } from "@/i18n/messages";
import { viewerLanguage } from "@/i18n/viewer-language";
import { buttonClass } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";

export default async function NotFound() {
  const language = await viewerLanguage(await getSession()).catch(() => "en" as const);
  const { shell } = getMessages(language);

  return (
    <main
      lang={language === "hi" ? "hi" : undefined}
      className="mx-auto flex min-h-dvh w-full max-w-100 flex-col items-center justify-center gap-3 px-4 py-10 text-center"
    >
      <h1 className="font-serif text-24 font-semibold">{shell.notFoundTitle}</h1>
      <p className="text-16 leading-normal text-ink-soft">{shell.notFoundBody}</p>
      <Link href="/" className={cx(buttonClass({ variant: "primary", size: 48 }), "mt-3")}>
        {shell.backHome}
      </Link>
    </main>
  );
}
