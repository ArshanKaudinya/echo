import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Id } from "@/contracts/common";
import { buttonClass } from "@/components/ui/button";
import { getMessages } from "@/i18n/messages";
import { viewerLanguage } from "@/i18n/viewer-language";
import { requireSession } from "@/server/auth/session";
import { findAccessibleClass } from "@/server/classes/access";
import { listTeacherLectures } from "@/server/teacher/teacher-lectures";
import { ClassCodeCard } from "./class-code-card";
import { ClassPicker } from "./class-picker";

export default async function Page({ params }: PageProps<"/teach/[classId]">) {
  const [{ classId }, user] = await Promise.all([params, requireSession()]);
  if (user.role !== "teacher") redirect("/");
  if (!Id.safeParse(classId).success) notFound();

  const [taughtClass, lectures, language] = await Promise.all([
    findAccessibleClass(classId, user),
    listTeacherLectures(classId),
    viewerLanguage(user),
  ]);
  if (!taughtClass) notFound();

  const [newest] = lectures;
  if (newest) redirect(`/teach/${classId}/lectures/${newest.id}`);

  const { teacher: t } = getMessages(language);
  return (
    <div className="h-full min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto flex max-w-120 flex-col gap-6 px-4 pt-5 pb-12 sm:pt-16">
        <ClassPicker className="sm:hidden" />
        <div className="flex flex-col gap-2">
          <h1 className="font-serif text-24 leading-8 font-semibold">{t.noLectures}</h1>
          <p className="text-16 leading-normal text-ink-soft">{t.noLecturesHint}</p>
        </div>
        <Link href={`/teach/${classId}/record`} className={buttonClass({ variant: "primary", size: 48 })}>
          {t.recordLecture}
        </Link>
        <ClassCodeCard code={taughtClass.code} t={t} />
      </div>
    </div>
  );
}
