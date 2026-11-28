import Link from "next/link";
import type { MyQuestionListItem, MyQuestionStatus } from "@/contracts/student";
import { formatClock } from "@/app/_shared/format";
import { Card } from "@/components/ui/card";
import { EmptyHint } from "@/components/ui/empty-hint";
import { Pill, type PillVariant } from "@/components/ui/pill";
import { SectionLabel } from "@/components/ui/section-label";
import { getMessages, type Messages } from "@/i18n/messages";
import { viewerLanguage } from "@/i18n/viewer-language";
import { requireSession } from "@/server/auth/session";
import { listMyQuestions } from "@/server/questions/my-questions";
import { groupMyDoubts, type MyDoubtGroup } from "./my-doubt-groups";

type MyDoubtsMessages = Messages["myDoubts"];

const pillOfStatus: Record<MyQuestionStatus, PillVariant> = {
  answered: "neutral",
  resolved: "success",
  unclear: "highlight",
  cleared: "success",
};

export default async function MyDoubtsPage() {
  const user = await requireSession();
  const [questions, language] = await Promise.all([listMyQuestions(user.userId), viewerLanguage(user)]);
  const { myDoubts } = getMessages(language);
  const groups = groupMyDoubts(questions);
  const groupLabel: Record<MyDoubtGroup, string> = {
    inClass: myDoubts.groupInClass,
    answered: myDoubts.groupAnswered,
    done: myDoubts.groupDone,
  };

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto flex max-w-180 flex-col gap-5.5 px-4 pt-6 pb-10">
        <h1 className="sr-only font-serif text-28 font-semibold sm:not-sr-only">{myDoubts.title}</h1>
        {groups.length === 0 ? (
          <EmptyHint size={16}>{myDoubts.empty}</EmptyHint>
        ) : (
          groups.map(({ group, questions: grouped }) => (
            <section key={group} className="flex flex-col gap-2">
              <SectionLabel level={2} size={12} className="px-1">
                {groupLabel[group]}
              </SectionLabel>
              <Card padding={0}>
                <ul>
                  {grouped.map((question) => (
                    <li key={question.id} className="border-t border-row-line first:border-t-0">
                      <MyDoubtRow question={question} messages={myDoubts} />
                    </li>
                  ))}
                </ul>
              </Card>
            </section>
          ))
        )}
      </div>
    </div>
  );
}

function MyDoubtRow({ question, messages }: { question: MyQuestionListItem; messages: MyDoubtsMessages }) {
  const statusLabel: Record<MyQuestionStatus, string> = {
    answered: messages.statusAnswered,
    resolved: messages.statusResolved,
    unclear: messages.statusUnclear,
    cleared: messages.statusCleared,
  };
  const lineQuery = question.citedLine ? `&line=${question.citedLine.id}` : "";
  const meta = question.citedLine
    ? `${question.lectureTitle} · ${formatClock(question.citedLine.startMs)}`
    : question.lectureTitle;

  return (
    <Link
      href={`/lectures/${question.lectureId}?doubt=${question.id}${lineQuery}`}
      className="flex flex-col gap-1.5 bg-surface px-4 py-3.5 no-underline hover:bg-canvas"
    >
      <span className="text-16 leading-snug font-semibold">{question.text}</span>
      <span className="flex flex-wrap items-center gap-2">
        <Pill variant={pillOfStatus[question.status]}>{statusLabel[question.status]}</Pill>
        <span className="text-13 text-ink-soft">{meta}</span>
      </span>
    </Link>
  );
}
