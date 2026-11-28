import { redirect } from "next/navigation";
import type { AppLanguage } from "@/contracts/enums";
import type { SessionUser } from "@/contracts/session";
import { requireSession } from "@/server/auth/session";
import { listJoinedClasses } from "@/server/student/student-classes";
import { I18nProvider } from "@/i18n/i18n-provider";
import { viewerLanguage } from "@/i18n/viewer-language";
import { DatabaseUnavailableNotice } from "@/components/database-unavailable-notice";
import { StudentChrome } from "./student-chrome";

const LANG_TAG: Record<AppLanguage, string> = { en: "en-IN", hi: "hi" };

export default async function StudentLayout({ children }: LayoutProps<"/">) {
  const user = await requireSession();
  if (user.role !== "student") redirect("/");

  const viewer = await readViewer(user);

  if (!viewer) {
    return (
      <main className="h-dvh p-4">
        <DatabaseUnavailableNotice />
      </main>
    );
  }

  return (
    <I18nProvider language={viewer.language}>
      <div lang={LANG_TAG[viewer.language]} className="flex h-dvh flex-col overflow-hidden">
        <StudentChrome language={viewer.language} studentName={user.name} classes={viewer.classes}>
          {children}
        </StudentChrome>
      </div>
    </I18nProvider>
  );
}

async function readViewer(user: SessionUser) {
  try {
    const [classes, language] = await Promise.all([listJoinedClasses(user), viewerLanguage(user)]);
    return { language, classes: classes.map(({ id, name, subject }) => ({ id, name, subject })) };
  } catch (error) {
    console.error("[student layout] could not read the student's classes", error);
    return null;
  }
}
