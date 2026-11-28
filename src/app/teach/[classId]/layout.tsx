import { notFound } from "next/navigation";
import { Id } from "@/contracts/common";
import type { ClassSummary } from "@/contracts/classes";
import { viewerLanguage } from "@/i18n/viewer-language";
import { requireSession } from "@/server/auth/session";
import { findAccessibleClass } from "@/server/classes/access";
import { listClasses } from "@/server/classes/classes";
import { AccountMenu } from "@/components/account-menu";
import { AppHeader } from "@/components/app-header";
import { DatabaseUnavailableNotice } from "@/components/database-unavailable-notice";
import { ClassChoiceProvider, type TeacherClass } from "./class-picker";
import { ClassHeader } from "./class-header";
import { TeacherBottomNav } from "./teacher-bottom-nav";

export default async function TeacherClassLayout({ children, params }: LayoutProps<"/teach/[classId]">) {
  const { classId } = await params;
  if (!Id.safeParse(classId).success) notFound();
  const user = await requireSession();
  const language = await viewerLanguage(user);

  let reads: [ClassSummary | null, ClassSummary[]];
  try {
    reads = await Promise.all([findAccessibleClass(classId, user), listClasses(user)]);
  } catch (error) {
    console.error("[teacher layout] could not read the teacher's classes", error);
    return (
      <>
        <AppHeader language={language} homeHref="/teach" account={<AccountMenu name={user.name} role="teacher" />} />
        <main className="min-h-0 flex-1 p-4">
          <DatabaseUnavailableNotice />
        </main>
      </>
    );
  }
  const [current, classList] = reads;
  if (!current) notFound();
  const classes: TeacherClass[] = classList.map(({ id, name, subject }) => ({ id, name, subject }));

  return (
    <ClassChoiceProvider classId={classId} classes={classes}>
      <ClassHeader teacherName={user.name} classId={classId} language={language} />
      <main className="min-h-0 flex-1">{children}</main>
      <TeacherBottomNav classId={classId} />
    </ClassChoiceProvider>
  );
}
