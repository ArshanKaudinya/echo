import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Id } from "@/contracts/common";
import { KeyNotSetNotice } from "@/components/key-not-set-notice";
import { getMessages } from "@/i18n/messages";
import { viewerLanguage } from "@/i18n/viewer-language";
import { getSpeechToText } from "@/server/adapters";
import { requireSession } from "@/server/auth/session";
import { findAccessibleClass } from "@/server/classes/access";
import { Recorder } from "./recorder";

export async function generateMetadata({ params }: PageProps<"/teach/[classId]/record">): Promise<Metadata> {
  const [{ classId }, user] = await Promise.all([params, requireSession()]);
  if (user.role !== "teacher" || !Id.safeParse(classId).success) return {};
  const [classroom, language] = await Promise.all([findAccessibleClass(classId, user), viewerLanguage(user)]);
  return classroom ? { title: getMessages(language).record.pageTitle(classroom.name) } : {};
}

export default async function RecordPage({ params }: PageProps<"/teach/[classId]/record">) {
  const { classId } = await params;
  const user = await requireSession();
  const [classroom, language] = await Promise.all([findAccessibleClass(classId, user), viewerLanguage(user)]);
  if (user.role !== "teacher" || !classroom) notFound();

  const { record: copy } = getMessages(language);
  const classroomLabel = classroom.subject ? `${classroom.name} · ${classroom.subject}` : classroom.name;

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto flex max-w-160 flex-col gap-5 px-5 pt-8 pb-12">
        <header className="flex flex-col gap-1">
          <h1 className="font-serif text-28 font-semibold">{copy.title}</h1>
          <p className="text-15 leading-6.25 text-ink-soft">{copy.forClass(classroomLabel)}</p>
        </header>
        {!getSpeechToText().isConfigured() && <KeyNotSetNotice title={copy.keyNotSetTitle}>{copy.keyNotSetBody}</KeyNotSetNotice>}
        <Recorder classroom={{ id: classroom.id, name: classroom.name }} classroomLabel={classroomLabel} />
      </div>
    </div>
  );
}
