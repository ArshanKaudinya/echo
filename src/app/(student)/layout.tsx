import { redirect } from "next/navigation";
import type { AppLanguage } from "@/contracts/enums";
import type { SessionUser } from "@/contracts/session";
import { requireSession } from "@/server/auth/session";
import { listClasses } from "@/server/classes/classes";
import { checkHealth } from "@/server/health";
import { listStudentLectures } from "@/server/student/student-lectures";
import { I18nProvider } from "@/i18n/i18n-provider";
import { viewerLanguage } from "@/i18n/viewer-language";
import { DatabaseUnavailableNotice } from "@/components/database-unavailable-notice";
import { StatusBanner } from "@/components/status-banner/status-banner";
import { continueCandidate } from "./lectures/lecture-progress";
import { StudentChrome } from "./student-chrome";

const LANG_TAG: Record<AppLanguage, string> = { en: "en-IN", hi: "hi" };

export default async function StudentLayout({ children }: LayoutProps<"/">) {
  const user = await requireSession();
  if (user.role !== "student") redirect("/");

  const [health, viewer] = await Promise.all([checkHealth(), readViewer(user)]);

  if (!viewer) {
    return (
      <div className="flex h-dvh flex-col overflow-hidden">
        <StatusBanner health={health} />
        <main className="min-h-0 flex-1 p-4">
          <DatabaseUnavailableNotice />
        </main>
      </div>
    );
  }

  return (
    <I18nProvider language={viewer.language}>
      <div lang={LANG_TAG[viewer.language]} className="flex h-dvh flex-col overflow-hidden">
        <StatusBanner health={health} />
        <StudentChrome
          studentName={user.name}
          classLabel={viewer.classLabel}
          shortClassLabel={viewer.shortClassLabel}
          defaultLectureId={viewer.defaultLectureId}
        >
          {children}
        </StudentChrome>
      </div>
    </I18nProvider>
  );
}

async function readViewer(user: SessionUser) {
  try {
    const [classList, language, lectures] = await Promise.all([
      listClasses(user),
      viewerLanguage(user),
      listStudentLectures(user.userId),
    ]);
    const classNames = [...new Set(classList.map((joined) => joined.name))];
    return {
      language,
      classLabel: classNames.join(", "),
      shortClassLabel: classNames[0] ?? "",
      defaultLectureId: continueCandidate(lectures)?.id ?? null,
    };
  } catch (error) {
    console.error("[student layout] could not read the student's classes", error);
    return null;
  }
}
