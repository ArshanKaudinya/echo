import Link from "next/link";
import type { LectureStatus } from "@/contracts/enums";
import type { Lecture } from "@/contracts/lectures";
import type { SessionUser } from "@/contracts/session";
import { requireSession } from "@/server/auth/session";
import { listLectures } from "@/server/lectures/lectures";
import { DatabaseUnavailableNotice } from "@/components/database-unavailable-notice";
import { EmptyState } from "@/components/empty-state";
import { ScreenHeader } from "@/components/screen-header";
import { primaryButton } from "@/components/styles";
import { formatDate } from "../format";

const STATUS_LABELS: Record<LectureStatus, string> = {
  recording: "Recording",
  draft: "Draft",
  published: "Published",
};

export async function TeacherHome({ classId }: { classId: string }) {
  const user = await requireSession();

  return (
    <>
      <ScreenHeader title="Lectures" subtitle="Record a class, publish it, and Echo answers from it." />
      <Link href={`/classes/${classId}/record`} className={`${primaryButton} w-full gap-2`}>
        <span aria-hidden="true" className="size-3 rounded-full bg-paper" />
        Start class
      </Link>
      <LectureList classId={classId} teacher={user} />
    </>
  );
}

async function LectureList({ classId, teacher }: { classId: string; teacher: SessionUser }) {
  let lectures: Lecture[];
  try {
    lectures = await listLectures(classId, teacher);
  } catch (error) {
    console.error("[lectures] could not list lectures", error);
    return <DatabaseUnavailableNotice />;
  }

  if (lectures.length === 0) {
    return (
      <EmptyState>
        No lectures yet. Each lecture you publish appears here with a link to its Insights: where students got stuck
        and the FAQs Echo drafts for you.
      </EmptyState>
    );
  }

  return (
    <ul className="space-y-3">
      {lectures.map((lecture) => {
        const lectureHref = `/classes/${classId}/lectures/${lecture.id}`;
        return (
          <li key={lecture.id} className="rounded-2xl border border-line bg-paper-raised">
            <Link href={lectureHref} className="block space-y-1 px-5 py-4 hover:bg-paper-deep">
              <span className="block truncate font-semibold">{lecture.topic}</span>
              <span className="block text-sm text-ink-soft">
                <span className={lecture.status === "published" ? "" : "font-medium text-accent-deep"}>
                  {STATUS_LABELS[lecture.status]}
                </span>
                {" · "}
                {lecture.publishedAt ? formatDate(lecture.publishedAt) : `Started ${formatDate(lecture.startedAt)}`}
              </span>
            </Link>
            {lecture.status === "published" && (
              <Link
                href={`${lectureHref}/insights`}
                className="flex min-h-11 items-center border-t border-line px-5 text-sm font-medium text-accent-deep hover:bg-paper-deep"
              >
                Insights
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}
