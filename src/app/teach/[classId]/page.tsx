import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Id } from "@/contracts/common";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cx } from "@/components/ui/cx";
import { getMessages } from "@/i18n/messages";
import { viewerLanguage } from "@/i18n/viewer-language";
import { requireSession } from "@/server/auth/session";
import { findAccessibleClass } from "@/server/classes/access";
import { countClassMembers } from "@/server/classes/classes";
import { listTeacherLectures } from "@/server/teacher/teacher-lectures";
import { ClassCard } from "./class-card";
import { LectureList } from "./lecture-list";
import { RenameClassButton } from "./rename-class-button";

export async function generateMetadata({ params }: PageProps<"/teach/[classId]">): Promise<Metadata> {
  const [{ classId }, user] = await Promise.all([params, requireSession()]);
  if (!Id.safeParse(classId).success) notFound();
  const taughtClass = await findAccessibleClass(classId, user);
  return { title: taughtClass?.name };
}

export default async function Page({ params }: PageProps<"/teach/[classId]">) {
  const [{ classId }, user] = await Promise.all([params, requireSession()]);
  if (user.role !== "teacher") redirect("/");
  if (!Id.safeParse(classId).success) notFound();

  const [taughtClass, lectures, studentCount, language] = await Promise.all([
    findAccessibleClass(classId, user),
    listTeacherLectures(classId),
    countClassMembers(classId),
    viewerLanguage(user),
  ]);
  if (!taughtClass) notFound();

  const copy = getMessages(language);
  const { teacher: t, teacherHome } = copy;
  const recordHref = `/teach/${classId}/record`;
  const heading = (
    <header className="flex items-start justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-0.5">
        <h1 className="font-serif text-26 leading-8 font-semibold">{taughtClass.name}</h1>
        {taughtClass.subject && <p className="text-15 text-ink-soft">{taughtClass.subject}</p>}
      </div>
      <RenameClassButton classId={classId} name={taughtClass.name} subject={taughtClass.subject} />
    </header>
  );
  const classCard = <ClassCard taughtClass={taughtClass} studentCount={studentCount} copy={copy} />;

  if (lectures.length === 0) {
    return (
      <div className="h-full overflow-y-auto">
        <div className="mx-auto flex max-w-120 flex-col gap-6 px-4 pt-6 pb-12 sm:pt-12">
          {heading}
          {classCard}
          <section aria-labelledby="first-lecture" className="flex flex-col gap-3">
            <h2 id="first-lecture" className="font-serif text-20 leading-7 font-semibold">
              {teacherHome.nextRecordTitle}
            </h2>
            <p className="text-15 leading-normal text-ink-soft">{t.noLecturesHint}</p>
            <Link href={recordHref} className={buttonClass({ variant: "primary", size: 48 })}>
              {t.recordLecture}
            </Link>
          </section>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto sm:grid sm:min-h-full sm:grid-cols-[260px_minmax(0,1fr)] sm:grid-rows-[auto_minmax(0,1fr)]">
      <div className="flex flex-col gap-4 px-4 pt-6 sm:col-start-2 sm:row-start-1 sm:px-8 sm:pt-7">
        {heading}
        <Link href={recordHref} className={cx(buttonClass({ variant: "primary", size: 48 }), "sm:hidden")}>
          {t.recordLecture}
        </Link>
      </div>
      <LectureList
        classId={classId}
        lectures={lectures}
        selectedId={null}
        t={t}
        className="px-2 pt-6 sm:col-start-1 sm:row-span-2 sm:row-start-1 sm:border-r sm:border-line sm:px-3 sm:pt-3.5 sm:pb-6"
      />
      <div className="grid max-w-260 content-start items-start gap-4 px-4 pt-6 pb-12 sm:col-start-2 sm:row-start-2 sm:px-8 lg:grid-cols-2">
        <Card padding={18} className="hidden flex-col items-start gap-3 sm:flex">
          <h2 className="font-serif text-20 leading-7 font-semibold">{teacherHome.recordCtaTitle}</h2>
          <p className="text-15 leading-normal text-ink-soft">{t.noLecturesHint}</p>
          <Link href={recordHref} className={buttonClass({ variant: "primary", size: 48 })}>
            {t.recordLecture}
          </Link>
        </Card>
        {classCard}
      </div>
    </div>
  );
}
