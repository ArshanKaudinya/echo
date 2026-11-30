"use client";

import { useId, useState, useSyncExternalStore, type MouseEvent } from "react";
import {
  HEAR_LEAD_IN_MS,
  type AnswerLanguage,
  type TextSize,
} from "@/contracts/enums";
import type { LineRef } from "@/contracts/lines";
import { QuestionText } from "@/contracts/questions";
import type {
  MyQuestion,
  StudentLectureSummary,
  StudentLectureView,
} from "@/contracts/student";
import { cx } from "@/components/ui/cx";
import { EmptyHint } from "@/components/ui/empty-hint";
import { useMessages } from "@/i18n/i18n-provider";
import { LectureList } from "../../lecture-list";
import { AskBar, AskContextRow, AskOptionsRow } from "./ask-bar";
import { AskForm } from "./ask-form";
import { ClassDoubtsSheet } from "./class-doubts-sheet";
import { DoubtSheet } from "./doubt-sheet";
import type { DoubtActions } from "./doubt-subject";
import { latestOf } from "./doubt-thread";
import { DoubtsPanel, type DoubtsPanelTab } from "./doubts-panel";
import { LectureHeader } from "./lecture-header";
import {
  selectedSubject,
  withOutcome,
  withoutCaughtUpOutcomes,
  type DoubtSelection,
  type RecordedOutcomes,
} from "./lecture-selection";
import { NotebookTranscript } from "./notebook-transcript";
import { PlayerBar } from "./player-bar";
import { PracticeCard } from "./practice-card";
import { ReplayActions } from "./replay-actions";
import { StartHere } from "./start-here";
import { TapLineHint, useTapLineHint } from "./tap-line-hint";
import { useAskFlow } from "./use-ask-flow";
import { useLecturePlayer } from "./use-lecture-player";
import { usePracticeState } from "./use-practice-state";
import { useProgressSaver } from "./use-progress-saver";
import { useSpaceToToggle } from "./use-space-to-toggle";

/** Tailwind's `xl`: from here the doubts panel replaces the sheets. */
const PANEL_QUERY = "(min-width: 80rem)";

function subscribeToLayout(onChange: () => void) {
  const query = window.matchMedia(PANEL_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/** The player and ask bar sit after the transcript, so its skip link jumps here past every line. */
const LECTURE_CONTROLS_ID = "lecture-controls";

function skipToControls(event: MouseEvent<HTMLAnchorElement>) {
  event.preventDefault();
  document.getElementById(LECTURE_CONTROLS_ID)?.focus();
}

const readUsesSheets = () => !window.matchMedia(PANEL_QUERY).matches;
/**
 * The server renders the panel layout: sheets stay closed and the practice card sits in the panel (hidden below `xl`).
 * Below `xl` the card then moves under the transcript, the one place markup follows the layout, so it is mounted once.
 */
const serverUsesSheets = () => false;

type LectureScreenProps = {
  view: StudentLectureView;
  lectures: StudentLectureSummary[];
  textSize: TextSize;
  answerLanguage: AnswerLanguage;
  initialPositionMs: number;
  initialFocusedLineId: string | null;
  initialDoubtId: string | null;
};

export function LectureScreen({
  view,
  lectures,
  textSize,
  answerLanguage,
  initialPositionMs,
  initialFocusedLineId,
  initialDoubtId,
}: LectureScreenProps) {
  const { lecture, askCounts, audio, classDoubts } = view;
  const {
    lecture: t,
    transcript: transcriptCopy,
    doubts: doubtsCopy,
  } = useMessages();
  /** A published transcript never changes; keeping the first copy stops each refresh from re-rendering every line. */
  const [lines] = useState(view.lines);
  const { audioProps, ...player } = useLecturePlayer({
    chunks: audio,
    initialPositionMs,
  });
  const { controls } = player;
  const askFlow = useAskFlow({ lectureId: lecture.id, onShow: showAsk });
  const practice = usePracticeState({
    lectureId: lecture.id,
    classId: lecture.classId,
    practice: view.practice,
    onListeningStart: controls.pause,
  });
  const tapLineHint = useTapLineHint();
  const practiceId = useId();

  const [focusedLineId, setFocusedLineId] = useState(initialFocusedLineId);
  const [contextLine, setContextLine] = useState<LineRef | null>(null);
  const [selection, setSelection] = useState<DoubtSelection | null>(
    initialDoubtId ? { kind: "mine", id: initialDoubtId } : null,
  );
  const [doubtSheetOpen, setDoubtSheetOpen] = useState(initialDoubtId !== null);
  const [classDoubtsSheetOpen, setClassDoubtsSheetOpen] = useState(false);
  const [panelTab, setPanelTab] = useState<DoubtsPanelTab>("ask");
  const [outcomes, setOutcomes] = useState<RecordedOutcomes>({});
  const [outcomesCheckedAgainst, setOutcomesCheckedAgainst] = useState(
    view.myQuestions,
  );
  if (outcomesCheckedAgainst !== view.myQuestions) {
    setOutcomesCheckedAgainst(view.myQuestions);
    setOutcomes((recorded) =>
      withoutCaughtUpOutcomes(recorded, view.myQuestions),
    );
  }
  const usesSheets = useSyncExternalStore(
    subscribeToLayout,
    readUsesSheets,
    serverUsesSheets,
  );

  useSpaceToToggle(controls);
  useProgressSaver({ lectureId: lecture.id, player });

  const subject = selectedSubject(selection, {
    active: askFlow.active,
    myQuestions: view.myQuestions,
    classDoubts,
    outcomes,
  });
  const hasAudio = audio.length > 0;

  function lineRef(lineId: string): LineRef | null {
    const line = lines.find((candidate) => candidate.id === lineId);
    return line
      ? { id: line.id, startMs: line.startMs, text: line.text }
      : null;
  }

  function tapLine(lineId: string) {
    const line = lineRef(lineId);
    if (!line) return;
    tapLineHint.dismiss();
    setFocusedLineId((focused) => (focused === lineId ? null : lineId));
    controls.seek(line.startMs);
  }

  function playFrom(lineId: string) {
    const line = lineRef(lineId);
    if (!line) return;
    controls.seek(line.startMs);
    controls.play();
    setFocusedLineId(null);
  }

  function askAbout(lineId: string) {
    setContextLine(lineRef(lineId));
    setFocusedLineId(null);
    setPanelTab("ask");
  }

  function ask(text: string, heardText: string) {
    void askFlow.ask(text, contextLine, { heardText });
    setContextLine(null);
    setFocusedLineId(null);
  }

  function showAsk() {
    setSelection({ kind: "ask" });
    setDoubtSheetOpen(true);
    setPanelTab("ask");
  }

  function select(next: DoubtSelection) {
    setSelection(next);
    setDoubtSheetOpen(true);
    setPanelTab("ask");
  }

  function selectFromClassDoubts(doubtId: string) {
    setClassDoubtsSheetOpen(false);
    select({ kind: "classmate", id: doubtId });
  }

  /** Closing the doubt, by ✕, the scrim or an action that finishes it, also forgets it, so it can't reappear elsewhere. */
  function closeDoubt() {
    setSelection(null);
    setDoubtSheetOpen(false);
  }

  function openPractice() {
    if (!usesSheets) {
      setPanelTab("practice");
      return;
    }
    const card = document.getElementById(practiceId);
    card?.scrollIntoView({ block: "start" });
    card?.focus({ preventScroll: true });
  }

  /** On phones the sheet steps aside so the line can be heard; "Back to answer" brings it back. */
  const doubtActions: DoubtActions = {
    onHear: (line) => {
      const endMs =
        lines.find((candidate) => candidate.id === line.id)?.endMs ??
        line.startMs;
      controls.playRange(Math.max(0, line.startMs - HEAR_LEAD_IN_MS), endMs);
      setDoubtSheetOpen(false);
    },
    onOutcome: (question: MyQuestion) =>
      setOutcomes((recorded) => ({ ...recorded, [question.id]: question })),
    onAskSimpler: (thread) => {
      const text = doubtsCopy
        .simplerQuestion(thread.root.text)
        .slice(0, QuestionText.maxLength ?? undefined);
      void askFlow.ask(text, thread.root.contextLine, {
        followUpOf: latestOf(thread).id,
      });
    },
    onAskAgain: (question) => {
      setContextLine(question.contextLine ?? question.citedLine);
      closeDoubt();
    },
    onRetry: askFlow.retry,
  };

  const practiceCard = practice && (
    <PracticeCard
      id={practiceId}
      state={practice}
      onAsk={(text) => void askFlow.ask(text, null)}
    />
  );
  const practiceUnderTranscript = usesSheets && practiceCard && (
    <div className="px-4 pb-10 sm:px-8">{practiceCard}</div>
  );

  return (
    <div className="grid h-full grid-cols-[minmax(0,1fr)] grid-rows-1 lg:grid-cols-[280px_minmax(0,1fr)] xl:grid-cols-[280px_minmax(0,1fr)_380px]">
      <LectureList
        lectures={lectures}
        selectedId={lecture.id}
        showContinue={false}
        className="hidden lg:flex"
      />
      <div className="flex min-h-0 flex-col">
        <LectureHeader lecture={lecture} />
        <StartHere
          moments={hasAudio ? view.keyMoments : []}
          hasPractice={practice !== null}
          onPlayClip={(clip) => controls.playRange(clip.startMs, clip.endMs)}
          onOpenPractice={openPractice}
        />
        {lines.length > 0 ? (
          <>
            <div className="relative z-10 h-0">
              <a
                href={`#${LECTURE_CONTROLS_ID}`}
                onClick={skipToControls}
                className="sr-only rounded-pill bg-ink text-14 font-semibold text-canvas no-underline focus:not-sr-only focus:mt-2 focus:ml-4 focus:inline-flex focus:px-4 focus:py-2.5"
              >
                {hasAudio
                  ? transcriptCopy.skipToPlayer
                  : transcriptCopy.skipToAsk}
              </a>
            </div>
            <NotebookTranscript
              lines={lines}
              askCounts={askCounts}
              textSize={textSize}
              position={player.position}
              focusedLineId={focusedLineId}
              onLineTap={tapLine}
              onPlayFrom={playFrom}
              onAskAbout={askAbout}
              beforeLines={
                tapLineHint.shown && (
                  <TapLineHint onDismiss={tapLineHint.dismiss} />
                )
              }
              afterLines={practiceUnderTranscript}
            />
          </>
        ) : (
          <div className="flex flex-1 flex-col gap-4 overflow-y-auto bg-paper p-4">
            <EmptyHint>{t.noTranscript}</EmptyHint>
            {practiceUnderTranscript}
          </div>
        )}
        <div
          id={LECTURE_CONTROLS_ID}
          tabIndex={-1}
          className="relative flex shrink-0 flex-col -outline-offset-3"
        >
          <ReplayActions
            inClip={player.state.inClip}
            onKeepListening={controls.keepListening}
            answerAway={usesSheets && subject !== null && !doubtSheetOpen}
            onBackToAnswer={() => setDoubtSheetOpen(true)}
            onCloseAnswer={closeDoubt}
          />
          {hasAudio && <PlayerBar player={player} />}
          <div
            className={cx(
              "xl:hidden",
              !hasAudio && "border-t border-line bg-surface pt-3",
            )}
          >
            <AskBar
              classId={lecture.classId}
              contextLine={contextLine}
              onClearContext={() => setContextLine(null)}
              onAsk={ask}
              answerPending={askFlow.answerPending}
              answerLanguage={answerLanguage}
              onListeningStart={controls.pause}
              classDoubtCount={classDoubts.length}
              onOpenClassDoubts={() => setClassDoubtsSheetOpen(true)}
            />
          </div>
        </div>
        {hasAudio && <audio {...audioProps} />}
        <DoubtSheet
          open={doubtSheetOpen && usesSheets}
          onOpenChange={(open) =>
            open ? setDoubtSheetOpen(true) : closeDoubt()
          }
          subject={subject}
          teacherName={lecture.teacherName}
          textSize={textSize}
          actions={doubtActions}
        />
        <ClassDoubtsSheet
          open={classDoubtsSheetOpen && usesSheets}
          onOpenChange={setClassDoubtsSheetOpen}
          classDoubts={classDoubts}
          onSelect={selectFromClassDoubts}
        />
      </div>
      <DoubtsPanel
        tab={panelTab}
        onTabChange={setPanelTab}
        teacherName={lecture.teacherName}
        textSize={textSize}
        subject={subject}
        myQuestions={view.myQuestions.map((question) =>
          withOutcome(question, outcomes),
        )}
        classDoubts={classDoubts}
        onSelectMine={(id) => select({ kind: "mine", id })}
        onSelectClassmate={(id) => select({ kind: "classmate", id })}
        onClose={closeDoubt}
        actions={doubtActions}
        practice={!usesSheets && practiceCard}
        footer={
          <>
            <AskOptionsRow answerLanguage={answerLanguage}>
              {contextLine && (
                <AskContextRow
                  contextLine={contextLine}
                  onClearContext={() => setContextLine(null)}
                  onAsk={ask}
                  answerPending={askFlow.answerPending}
                />
              )}
            </AskOptionsRow>
            <AskForm
              classId={lecture.classId}
              contextLine={contextLine}
              shape="panel"
              answerPending={askFlow.answerPending}
              onAsk={ask}
              onListeningStart={controls.pause}
            />
          </>
        }
      />
    </div>
  );
}
