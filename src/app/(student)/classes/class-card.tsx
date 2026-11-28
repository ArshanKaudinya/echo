import Link from "next/link";
import { Card } from "@/components/ui/card";
import { Pill } from "@/components/ui/pill";
import { ProgressBar } from "@/components/ui/progress-bar";
import type { Messages } from "@/i18n/messages";
import type { ClassCardData } from "./class-cards";
import { continueAction } from "./[classId]/lecture-progress";

type ClassCardProps = {
  card: ClassCardData;
  messages: Pick<Messages, "home" | "lectures">;
};

export function ClassCard({ card, messages }: ClassCardProps) {
  const { classInfo, lectureCount, newCount, candidate } = card;
  const { home, lectures } = messages;
  const details = classInfo.subject ? `${classInfo.name} · ${classInfo.teacherName}` : classInfo.teacherName;

  return (
    <Card padding={0} className="w-full">
      <Link
        href={`/classes/${classInfo.id}`}
        className="flex h-full min-h-40 flex-col gap-4 p-4.5 text-ink no-underline -outline-offset-3 hover:bg-hover-fill hover:text-ink"
      >
        <span className="flex min-w-0 flex-col gap-1">
          <span className="truncate font-serif text-21 leading-tight font-semibold">
            {classInfo.subject ?? classInfo.name}
          </span>
          <span className="truncate text-14 text-ink-soft">{details}</span>
        </span>
        <span className="flex items-center gap-2 text-14 text-ink-soft">
          {home.lectureCount(lectureCount)}
          {newCount > 0 && <Pill variant="highlight">{home.newCount(newCount)}</Pill>}
        </span>
        {candidate && (
          <span className="mt-auto flex flex-col gap-2 border-t border-row-line pt-3.5">
            <span className="truncate text-14 font-medium">
              {continueAction(candidate) === "resume" ? home.continueOn(candidate.title) : home.startOn(candidate.title)}
            </span>
            {continueAction(candidate) === "resume" && (
              <ProgressBar value={(candidate.positionMs ?? 0) / candidate.durationMs} label={lectures.played} />
            )}
          </span>
        )}
      </Link>
    </Card>
  );
}
