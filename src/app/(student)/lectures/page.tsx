import { redirect } from "next/navigation";
import { requireSession } from "@/server/auth/session";
import { listClasses } from "@/server/classes/classes";
import { listStudentLectures } from "@/server/student/student-lectures";
import { LectureList } from "./lecture-list";
import { continueCandidate } from "./lecture-progress";
import { WideScreenRedirect } from "./wide-screen-redirect";

export default async function LecturesPage() {
  const user = await requireSession();
  const [classes, lectures] = await Promise.all([listClasses(user), listStudentLectures(user.userId)]);
  if (classes.length === 0) redirect("/join");
  const candidate = continueCandidate(lectures);

  return (
    <div className="flex h-full min-h-0">
      <LectureList lectures={lectures} selectedId={null} showContinue />
      {candidate && <WideScreenRedirect href={`/lectures/${candidate.id}`} />}
    </div>
  );
}
