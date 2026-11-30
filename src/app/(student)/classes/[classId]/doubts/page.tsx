import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Id } from "@/contracts/common";
import type { MyQuestionListItem } from "@/contracts/student";
import { classLabel } from "@/app/_shared/class-label";
import { formatClock } from "@/app/_shared/format";
import { Card } from "@/components/ui/card";
import { EmptyHint } from "@/components/ui/empty-hint";
import { Pill, type PillVariant } from "@/components/ui/pill";
import { getMessages, type Messages } from "@/i18n/messages";
import { viewerLanguage } from "@/i18n/viewer-language";
import { requireSession } from "@/server/auth/session";
import { listMyQuestions } from "@/server/questions/my-questions";
import { listJoinedClasses } from "@/server/student/student-classes";
import { groupMyDoubts, type MyDoubtGroup } from "./my-doubt-groups";
import { MyDoubtsTabs } from "./my-doubts-tabs";
import { questionStanding, standingLabel, type QuestionStanding } from "./question-standing";

const pillOfStanding: Record<QuestionStanding, PillVariant> = {
  answered: "neutral",
  understood: "success",
  stillUnclear: "neutral",
  inClassDoubts: "highlight",
  takenUp: "success",
};

export async function generateMetadata(): Promise<Metadata> {
  const user = await requireSession();
  return { title: getMessages(await viewerLanguage(user)).myDoubts.title };
}

export default async function MyDoubtsPage({ params }: PageProps<"/classes/[classId]/doubts">) {
  const [{ classId }, user] = await Promise.all([params, requireSession()]);
  if (!Id.safeParse(classId).success) notFound();
  const [classes, questions, language] = await Promise.all([
    listJoinedClasses(user),
    listMyQuestions(user.userId, { classId }),
    viewerLanguage(user),
  ]);
  const joined = classes.find((candidate) => candidate.id === classId);
  if (!joined) notFound();
  const { myDoubts, doubts } = getMessages(language);
  const groups = groupMyDoubts(questions);
  const groupLabel: Record<MyDoubtGroup, string> = {
    inClass: myDoubts.groupInClass,
    stillUnclear: myDoubts.groupStillUnclear,
    answered: myDoubts.groupAnswered,
    done: myDoubts.groupDone,
  };

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto flex max-w-180 flex-col gap-5.5 px-4 pt-6 pb-10">
        <div className="flex flex-col gap-1">
          <h1 className="font-serif text-24 font-semibold sm:text-28">{myDoubts.title}</h1>
          <p className="text-15 text-ink-soft">{myDoubts.acrossLectures}</p>
        </div>
        {groups.length === 0 ? (
          <EmptyHint size={16}>{myDoubts.empty(classLabel(joined))}</EmptyHint>
        ) : (
          <MyDoubtsTabs
            label={myDoubts.tabsLabel}
            tabs={groups.map(({ group, questions: grouped }) => ({
              group,
              label: groupLabel[group],
              count: grouped.length,
              list: (
                <Card padding={0}>
                  <ul>
                    {grouped.map((question) => (
                      <li key={question.id} className="border-t border-row-line first:border-t-0">
                        <MyDoubtRow
                          classId={classId}
                          question={question}
                          messages={doubts}
                          teacherRepliedLabel={myDoubts.teacherReplied}
                          showStanding={group === "done"}
                        />
                      </li>
                    ))}
                  </ul>
                </Card>
              ),
            }))}
          />
        )}
      </div>
    </div>
  );
}

type MyDoubtRowProps = {
  classId: string;
  question: MyQuestionListItem;
  messages: Messages["doubts"];
  teacherRepliedLabel: string;
  /** Only where a tab mixes standings (Done: understood or taken up); elsewhere the tab already says it. */
  showStanding: boolean;
};

function MyDoubtRow({ classId, question, messages, teacherRepliedLabel, showStanding }: MyDoubtRowProps) {
  const standing = questionStanding(question);
  const lineQuery = question.citedLine ? `&line=${question.citedLine.id}` : "";
  const meta = question.citedLine
    ? `${question.lectureTitle} · ${formatClock(question.citedLine.startMs)}`
    : question.lectureTitle;

  return (
    <Link
      href={`/classes/${classId}/lectures/${question.lectureId}?doubt=${question.id}${lineQuery}`}
      className="flex flex-col gap-1.5 bg-surface px-4 py-3.5 no-underline hover:bg-canvas"
    >
      <span className="text-16 leading-snug font-semibold">{question.text}</span>
      <span className="flex flex-wrap items-center gap-2">
        {question.teacherReply && <Pill variant="success">{teacherRepliedLabel}</Pill>}
        {showStanding && <Pill variant={pillOfStanding[standing]}>{messages[standingLabel[standing]]}</Pill>}
        <span className="text-13 text-ink-soft">{meta}</span>
      </span>
    </Link>
  );
}
