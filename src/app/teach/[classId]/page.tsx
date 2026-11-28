import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Id } from "@/contracts/common";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getMessages } from "@/i18n/messages";
import { viewerLanguage } from "@/i18n/viewer-language";
import { requireSession } from "@/server/auth/session";
import { findAccessibleClass } from "@/server/classes/access";
import { countClassMembers } from "@/server/classes/classes";
import { listOpenClassDoubts } from "@/server/teacher/open-class-doubts";
import { listTeacherLectures } from "@/server/teacher/teacher-lectures";
import { ClassCard } from "./class-card";
import { LectureListColumn } from "./lecture-list-column";
import { OpenDoubts } from "./open-doubts";

export async function generateMetadata({ params }: PageProps<"/teach/[classId]">): Promise<Metadata> {
  const [{ classId }, user] = await Promise.all([params, requireSession()]);
  if (!Id.safeParse(classId).success) notFound();
  const taughtClass = await findAccessibleClass(classId, user);
  return { title: taughtClass?.name };
}

/** The header already names the class and offers Record, so the page starts with its content. */
export default async function Page({ params }: PageProps<"/teach/[classId]">) {
  const [{ classId }, user] = await Promise.all([params, requireSession()]);
  if (user.role !== "teacher") redirect("/");
  if (!Id.safeParse(classId).success) notFound();

  const [taughtClass, lectures, studentCount, openDoubts, language] = await Promise.all([
    findAccessibleClass(classId, user),
    listTeacherLectures(classId),
    countClassMembers(classId),
    listOpenClassDoubts(classId),
    viewerLanguage(user),
  ]);
  if (!taughtClass) notFound();

  const copy = getMessages(language);
  const t = copy.teacher;
  const heading = <h1 className="sr-only">{taughtClass.name}</h1>;

  if (lectures.length === 0) {
    return (
      <div className="h-full overflow-y-auto">
        <div className="mx-auto flex max-w-120 flex-col gap-4 px-4 pt-6 pb-12 sm:pt-12">
          {heading}
          <Card padding={18} className="flex flex-col items-start gap-3">
            <h2 className="font-serif text-20 leading-7 font-semibold">{t.firstLectureTitle}</h2>
            <p className="text-15 leading-normal text-ink-soft">{t.noLecturesHint}</p>
            <Link href={`/teach/${classId}/record`} className={buttonClass({ variant: "primary", size: 48 })}>
              {t.recordLecture}
            </Link>
          </Card>
          <ClassCard taughtClass={taughtClass} studentCount={studentCount} copy={copy} />
        </div>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto sm:grid sm:grid-cols-[260px_minmax(0,1fr)] sm:grid-rows-[minmax(0,1fr)] sm:overflow-hidden">
      {heading}
      <OpenDoubts
        classId={classId}
        doubts={openDoubts}
        copy={copy}
        className="px-4 pt-5 sm:col-start-2 sm:row-start-1 sm:overflow-y-auto sm:px-8 sm:pt-7 sm:pb-12 *:max-w-160"
      />
      <LectureListColumn
        taughtClass={taughtClass}
        studentCount={studentCount}
        lectures={lectures}
        selectedId={null}
        copy={copy}
        className="flex sm:col-start-1 sm:row-start-1 sm:overflow-y-auto"
      />
    </div>
  );
}
