import { useId, useState, type ReactNode } from "react";
import type { TextSize } from "@/contracts/enums";
import type { LineRef } from "@/contracts/lines";
import type { ClassDoubt, MyQuestion } from "@/contracts/student";
import { cx } from "@/components/ui/cx";
import { EmptyHint } from "@/components/ui/empty-hint";
import { Tabs, tabId, tabPanelId, type Tab } from "@/components/ui/tabs";
import { useMessages } from "@/i18n/i18n-provider";
import { questionStanding, standingLabel } from "../../doubts/question-standing";
import { ClassDoubtRow } from "./class-doubt-row";
import { DoubtCard } from "./doubt-card";
import type { DoubtSubject } from "./doubt-subject";
import { ShareDoubtSheet } from "./share-doubt-sheet";

export type DoubtsPanelTab = "ask" | "yours" | "class" | "practice";

type DoubtsPanelProps = {
  tab: DoubtsPanelTab;
  onTabChange: (tab: DoubtsPanelTab) => void;
  teacherName: string;
  textSize: TextSize;
  subject: DoubtSubject | null;
  myQuestions: MyQuestion[];
  classDoubts: ClassDoubt[];
  onSelectMine: (questionId: string) => void;
  onSelectClassmate: (doubtId: string) => void;
  onClose: () => void;
  onHear: (line: LineRef) => void;
  onOutcome: (question: MyQuestion) => void;
  onAskSimpler: (question: string, contextLine: LineRef | null) => void;
  onRetry: () => void;
  /** The practice question; its tab shows only when the lecture has one. */
  practice: ReactNode;
  /** The ask form, under the Ask tab. */
  footer: ReactNode;
};

/** The desktop doubts column (from 1280px), one tab at a time; phones and tablets use the doubt sheets instead. */
export function DoubtsPanel({
  tab,
  onTabChange,
  teacherName,
  textSize,
  subject,
  myQuestions,
  classDoubts,
  onSelectMine,
  onSelectClassmate,
  onClose,
  onHear,
  onOutcome,
  onAskSimpler,
  onRetry,
  practice,
  footer,
}: DoubtsPanelProps) {
  const { doubts } = useMessages();
  const idPrefix = useId();
  const titleId = useId();
  const [sharing, setSharing] = useState<MyQuestion | null>(null);
  const shownQuestionId = subject?.kind === "mine" ? subject.question.id : null;
  const tabs: Tab<DoubtsPanelTab>[] = [
    { value: "ask", label: doubts.tabAsk },
    { value: "yours", label: doubts.tabYours, count: myQuestions.length },
    { value: "class", label: doubts.tabClass, count: classDoubts.length },
    ...(practice ? [{ value: "practice", label: doubts.tabPractice } as const] : []),
  ];
  const shownTab = tabs.some((candidate) => candidate.value === tab) ? tab : "ask";

  return (
    <aside aria-labelledby={`${idPrefix}-title`} className="hidden min-h-0 flex-col border-l border-line bg-surface xl:flex">
      <h2 id={`${idPrefix}-title`} className="sr-only">
        {doubts.panelTitle}
      </h2>
      <Tabs
        label={doubts.panelTabsLabel}
        idPrefix={idPrefix}
        tabs={tabs}
        selected={shownTab}
        onSelect={onTabChange}
        className="shrink-0 px-5.5"
      />
      <div
        role="tabpanel"
        id={tabPanelId(idPrefix, shownTab)}
        aria-labelledby={tabId(idPrefix, shownTab)}
        tabIndex={0}
        className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-5.5 py-4.5 -outline-offset-3"
      >
        {shownTab === "ask" &&
          (subject ? (
            <DoubtCard
              subject={subject}
              variant="panel"
              titleId={titleId}
              teacherName={teacherName}
              textSize={textSize}
              onHear={onHear}
              onClose={onClose}
              onOutcome={onOutcome}
              onAskSimpler={onAskSimpler}
              onAskClass={setSharing}
              onRetry={onRetry}
            />
          ) : (
            <EmptyHint>{doubts.emptyHint}</EmptyHint>
          ))}
        {shownTab === "yours" &&
          (myQuestions.length > 0 ? (
            <ul>
              {myQuestions.map((question) => (
                <li key={question.id} className="border-t border-row-line first:border-t-0">
                  <button
                    type="button"
                    aria-current={question.id === shownQuestionId ? "true" : undefined}
                    onClick={() => onSelectMine(question.id)}
                    className={cx(
                      "flex w-full items-start justify-between gap-3 py-3 text-left text-15 leading-5.25 hover:text-ink-deep",
                      question.id === shownQuestionId && "font-semibold",
                    )}
                  >
                    <span className="min-w-0">{question.text}</span>
                    <span className="shrink-0 text-12 font-medium text-ink-soft">
                      {doubts[standingLabel[questionStanding(question)]]}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyHint>{doubts.yoursEmpty}</EmptyHint>
          ))}
        {shownTab === "class" &&
          (classDoubts.length > 0 ? (
            <>
              <ul>
                {classDoubts.map((doubt) => (
                  <ClassDoubtRow key={doubt.id} doubt={doubt} onOpen={() => onSelectClassmate(doubt.id)} />
                ))}
              </ul>
              <p className="pt-3 text-13 leading-4.5 text-ink-soft">{doubts.voteNote}</p>
            </>
          ) : (
            <EmptyHint>{doubts.classEmpty}</EmptyHint>
          ))}
        {shownTab === "practice" && practice}
      </div>
      {shownTab === "ask" && <div className="flex flex-col gap-2 border-t border-line px-5.5 pt-3 pb-4.5">{footer}</div>}
      <ShareDoubtSheet
        question={sharing}
        teacherName={teacherName}
        onClose={() => setSharing(null)}
        onShared={onOutcome}
        closeDoubtSheet={undefined}
      />
    </aside>
  );
}
