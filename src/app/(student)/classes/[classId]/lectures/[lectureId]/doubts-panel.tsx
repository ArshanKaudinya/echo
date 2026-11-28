import { useId, type ReactNode } from "react";
import type { LineRef } from "@/contracts/lines";
import type { ClassDoubt, MyQuestion, MyQuestionStatus } from "@/contracts/student";
import { EmptyHint } from "@/components/ui/empty-hint";
import { SectionLabel } from "@/components/ui/section-label";
import { useMessages } from "@/i18n/i18n-provider";
import { ClassDoubtRow } from "./class-doubt-row";
import { DoubtCard } from "./doubt-card";
import type { DoubtSubject } from "./doubt-subject";

type DoubtsPanelProps = {
  teacherName: string;
  subject: DoubtSubject | null;
  myQuestions: MyQuestion[];
  classDoubts: ClassDoubt[];
  onSelectMine: (questionId: string) => void;
  onSelectClassmate: (doubtId: string) => void;
  onClose: () => void;
  onHear: (line: LineRef) => void;
  onOutcome: (question: MyQuestion) => void;
  onRetry: () => void;
  footer: ReactNode;
};

const statusMessage: Record<
  MyQuestionStatus,
  "statusAnswered" | "statusUnderstood" | "statusInClassDoubts" | "statusTakenUp"
> = {
  answered: "statusAnswered",
  resolved: "statusUnderstood",
  unclear: "statusInClassDoubts",
  cleared: "statusTakenUp",
};

/** The desktop doubts column (from 1024px); phones and tablets use the doubt sheets instead. */
export function DoubtsPanel({
  teacherName,
  subject,
  myQuestions,
  classDoubts,
  onSelectMine,
  onSelectClassmate,
  onClose,
  onHear,
  onOutcome,
  onRetry,
  footer,
}: DoubtsPanelProps) {
  const { doubts } = useMessages();
  const titleId = useId();
  const shownQuestionId = subject?.kind === "mine" ? subject.question.id : null;
  const otherQuestions = myQuestions.filter((question) => question.id !== shownQuestionId);

  return (
    <aside className="hidden min-h-0 flex-col border-l border-line bg-surface lg:flex">
      <header className="flex items-baseline justify-between px-5.5 pt-5 pb-3">
        <h2 className="font-serif text-18 font-semibold">{doubts.panelTitle}</h2>
        <p className="text-13 text-ink-soft">{doubts.aboutLecture}</p>
      </header>
      <div className="flex min-h-0 flex-1 flex-col gap-4.5 overflow-y-auto overscroll-contain px-5.5 pb-4">
        {subject ? (
          <DoubtCard
            subject={subject}
            variant="panel"
            titleId={titleId}
            teacherName={teacherName}
            onHear={onHear}
            onClose={onClose}
            onOutcome={onOutcome}
            onRetry={onRetry}
          />
        ) : (
          <EmptyHint>{doubts.emptyHint}</EmptyHint>
        )}
        {otherQuestions.length > 0 && (
          <section>
            <SectionLabel level={3} className="pb-1.5">
              {doubts.yourDoubtsHere}
            </SectionLabel>
            <ul>
              {otherQuestions.map((question) => (
                <li key={question.id} className="border-t border-row-line">
                  <button
                    type="button"
                    onClick={() => onSelectMine(question.id)}
                    className="flex w-full items-start justify-between gap-3 py-2.5 text-left text-15 leading-5.25 hover:text-ink-deep"
                  >
                    <span className="min-w-0">{question.text}</span>
                    <span className="shrink-0 text-12 font-medium text-ink-soft">
                      {doubts[statusMessage[question.status]]}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
        {classDoubts.length > 0 && (
          <section>
            <SectionLabel level={3} className="pb-1.5">
              {doubts.classDoubtsLabel}
            </SectionLabel>
            <ul>
              {classDoubts.map((doubt) => (
                <ClassDoubtRow key={doubt.id} doubt={doubt} onOpen={() => onSelectClassmate(doubt.id)} />
              ))}
            </ul>
            <p className="pt-2 text-13 leading-4.5 text-ink-soft">{doubts.voteNote}</p>
          </section>
        )}
      </div>
      <div className="flex flex-col gap-2 border-t border-line px-5.5 pt-3 pb-4.5">{footer}</div>
    </aside>
  );
}
