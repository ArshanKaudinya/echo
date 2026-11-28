import { redirect } from "next/navigation";
import { requireSession } from "@/server/auth/session";
import { listClasses } from "@/server/classes/classes";
import { listStudentLectures } from "@/server/student/student-lectures";
import { getMessages } from "@/i18n/messages";
import { viewerLanguage } from "@/i18n/viewer-language";
import { LoadingDots } from "@/components/ui/loading-dots";
import { LectureList } from "./lecture-list";
import { continueCandidate } from "./lecture-progress";
import { WideScreenRedirect } from "./wide-screen-redirect";

/** `?open=continue` opens the default lecture straight away; the sign-in form sends wide screens here. */
export default async function LecturesPage({ searchParams }: PageProps<"/lectures">) {
  const [{ open }, user] = await Promise.all([searchParams, requireSession()]);
  const [classes, lectures, language] = await Promise.all([
    listClasses(user),
    listStudentLectures(user.userId),
    viewerLanguage(user),
  ]);
  if (classes.length === 0) redirect("/join");
  const candidate = continueCandidate(lectures);
  if (candidate && open === "continue") redirect(`/lectures/${candidate.id}`);

  return (
    <div className="flex h-full min-h-0">
      <LectureList lectures={lectures} selectedId={null} showContinue />
      <div className="hidden min-w-0 flex-1 items-center justify-center bg-paper sm:flex">
        {candidate && (
          <>
            <LoadingDots label={getMessages(language).lectures.openingLecture} />
            <WideScreenRedirect href={`/lectures/${candidate.id}`} />
          </>
        )}
      </div>
    </div>
  );
}
