import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Id } from "@/contracts/common";
import { EmptyHint } from "@/components/ui/empty-hint";
import { getMessages } from "@/i18n/messages";
import { viewerLanguage } from "@/i18n/viewer-language";
import { requireSession } from "@/server/auth/session";
import { listJoinedClasses } from "@/server/student/student-classes";
import { listClassLectures } from "@/server/student/student-lectures";
import { ContinueCard } from "./continue-card";
import { LectureList } from "./lecture-list";
import { continueCandidate } from "./lecture-progress";

async function findJoinedClass(classId: string) {
  const user = await requireSession();
  if (!Id.safeParse(classId).success) return { user, joined: null };
  const joined = (await listJoinedClasses(user)).find((candidate) => candidate.id === classId) ?? null;
  return { user, joined };
}

export async function generateMetadata({ params }: PageProps<"/classes/[classId]">): Promise<Metadata> {
  const { joined } = await findJoinedClass((await params).classId);
  return joined ? { title: joined.name } : {};
}

export default async function ClassPage({ params }: PageProps<"/classes/[classId]">) {
  const { user, joined } = await findJoinedClass((await params).classId);
  if (!joined) notFound();

  const [lectures, language] = await Promise.all([listClassLectures(user.userId, joined.id), viewerLanguage(user)]);
  const t = getMessages(language).lectures;
  const candidate = continueCandidate(lectures);

  return (
    <div className="flex h-full min-h-0">
      <h1 className="sr-only sm:hidden">{joined.name}</h1>
      <LectureList lectures={lectures} selectedId={null} showContinue />
      <section className="hidden min-w-0 flex-1 overflow-y-auto bg-paper sm:block">
        <div className="mx-auto flex max-w-160 flex-col gap-6 px-8 pt-10 pb-12 lg:px-12">
          <div className="flex flex-col gap-1">
            <h1 className="font-serif text-28 leading-tight font-semibold">{joined.subject ?? joined.name}</h1>
            <p className="text-15 text-ink-soft">
              {joined.subject ? `${joined.name} · ${joined.teacherName}` : joined.teacherName}
            </p>
          </div>
          {candidate ? (
            <ContinueCard lecture={candidate} size="overview" />
          ) : (
            <EmptyHint size={16}>
              {lectures.length === 0 ? t.noLecturesFromTeacher(joined.teacherName) : t.allCaughtUp}
            </EmptyHint>
          )}
        </div>
      </section>
    </div>
  );
}
