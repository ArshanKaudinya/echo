"use client";

import { useState, useSyncExternalStore, type MouseEvent } from "react";
import { HEAR_LEAD_IN_MS, type AnswerLanguage, type TextSize } from "@/contracts/enums";
import type { LineRef } from "@/contracts/lines";
import type { MyQuestion, StudentLectureSummary, StudentLectureView } from "@/contracts/student";
import { cx } from "@/components/ui/cx";
import { EmptyHint } from "@/components/ui/empty-hint";
import { useMessages } from "@/i18n/i18n-provider";
import { LectureList } from "../../lecture-list";
import { AskBar, AskContextRow, AskOptionsRow } from "./ask-bar";
import { AskForm } from "./ask-form";
import { ClassDoubtsSheet } from "./class-doubts-sheet";
import { DoubtSheet } from "./doubt-sheet";
import { DoubtsPanel, type DoubtsPanelTab } from "./doubts-panel";
import { LectureHeader } from "./lecture-header";
import { selectedSubject, withOutcome, type DoubtSelection, type RecordedOutcomes } from "./lecture-selection";
import { PracticeCard } from "./practice-card";
import { NotebookTranscript } from "./notebook-transcript";
import { PlayerBar } from "./player-bar";
import { TapLineHint } from "./tap-line-hint";
import { useAskFlow } from "./use-ask-flow";
import { useLecturePlayer } from "./use-lecture-player";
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
/** Sheets only change whether a `<dialog>` is shown, never the markup, so hydrating with them closed shifts nothing. */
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
  const { lecture, askCounts, audio, myQuestions } = view;
  const classmateDoubts = view.classDoubts.filter((doubt) => !doubt.postedByMe);
  const { lecture: t, transcript: transcriptCopy } = useMessages();
  /** A published transcript never changes; keeping the first copy stops each refresh from re-rendering every line. */
  const [lines] = useState(view.lines);
  const { audioProps, ...player } = useLecturePlayer({ chunks: audio, initialPositionMs });
  const { controls } = player;
  const askFlow = useAskFlow({ lectureId: lecture.id, onShow: showAsk });

  const [focusedLineId, setFocusedLineId] = useState(initialFocusedLineId);
  const [contextLine, setContextLine] = useState<LineRef | null>(null);
  const [selection, setSelection] = useState<DoubtSelection | null>(
    initialDoubtId ? { kind: "mine", id: initialDoubtId } : null,
  );
  const [doubtSheetOpen, setDoubtSheetOpen] = useState(initialDoubtId !== null);
  const [classDoubtsSheetOpen, setClassDoubtsSheetOpen] = useState(false);
  const [panelTab, setPanelTab] = useState<DoubtsPanelTab>("ask");
  const [outcomes, setOutcomes] = useState<RecordedOutcomes>({});
  const usesSheets = useSyncExternalStore(subscribeToLayout, readUsesSheets, serverUsesSheets);

  useSpaceToToggle(controls);
  useProgressSaver({ lectureId: lecture.id, player });

  const subject = selectedSubject(selection, { active: askFlow.active, myQuestions, classDoubts: classmateDoubts, outcomes });

  function lineRef(lineId: string): LineRef | null {
    const line = lines.find((candidate) => candidate.id === lineId);
    return line ? { id: line.id, startMs: line.startMs, text: line.text } : null;
  }

  function tapLine(lineId: string) {
    const line = lineRef(lineId);
    if (!line) return;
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
    void askFlow.ask(text, contextLine, heardText);
    setContextLine(null);
    setFocusedLineId(null);
  }

  function askAboutLine(text: string, line: LineRef | null) {
    void askFlow.ask(text, line);
  }

  const practiceCard = view.practice && (
    <PracticeCard
      lectureId={lecture.id}
      classId={lecture.classId}
      practice={view.practice}
      onAsk={(text) => askAboutLine(text, null)}
    />
  );

  function showAsk() {
    setSelection({ kind: "ask" });
    setDoubtSheetOpen(true);
    setPanelTab("ask");
  }

  function hear(line: LineRef) {
    controls.seek(Math.max(0, line.startMs - HEAR_LEAD_IN_MS));
    controls.play();
    setDoubtSheetOpen(false);
  }

  function select(next: DoubtSelection) {
    setSelection(next);
    setDoubtSheetOpen(true);
    setPanelTab("ask");
  }

  function selectFromClassDoubts(doubtId: string) {
    setClassDoubtsSheetOpen(false);
    setSelection({ kind: "classmate", id: doubtId });
    setDoubtSheetOpen(true);
  }

  function recordOutcome(question: MyQuestion) {
    setOutcomes((recorded) => ({ ...recorded, [question.id]: question }));
  }

  const hasAudio = audio.length > 0;

  return (
    <div className="grid h-full grid-cols-[minmax(0,1fr)] grid-rows-1 sm:grid-cols-[300px_minmax(0,1fr)] xl:grid-cols-[280px_minmax(0,1fr)_380px]">
      <LectureList lectures={lectures} selectedId={lecture.id} showContinue={false} className="hidden sm:flex" />
      <div className="flex min-h-0 flex-col">
        <LectureHeader lecture={lecture} />
        {lines.length > 0 ? (
          <>
            <div className="relative z-10 h-0">
              <a
                href={`#${LECTURE_CONTROLS_ID}`}
                onClick={skipToControls}
                className="sr-only rounded-pill bg-ink text-14 font-semibold text-canvas no-underline focus:not-sr-only focus:mt-2 focus:ml-4 focus:inline-flex focus:px-4 focus:py-2.5"
              >
                {hasAudio ? transcriptCopy.skipToPlayer : transcriptCopy.skipToAsk}
              </a>
              <TapLineHint />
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
              afterLines={practiceCard && <div className="px-4 pb-10 sm:px-8 xl:hidden">{practiceCard}</div>}
            />
          </>
        ) : (
          <div className="flex-1 overflow-y-auto bg-paper p-4">
            <EmptyHint>{t.noTranscript}</EmptyHint>
          </div>
        )}
        <div id={LECTURE_CONTROLS_ID} tabIndex={-1} className="flex shrink-0 flex-col -outline-offset-3">
          {hasAudio && <PlayerBar player={player} />}
          <div className={cx("xl:hidden", !hasAudio && "border-t border-line bg-surface pt-3")}>
            <AskBar
              classId={lecture.classId}
              contextLine={contextLine}
              onClearContext={() => setContextLine(null)}
              onAsk={ask}
              answerPending={askFlow.answerPending}
              answerLanguage={answerLanguage}
              onListeningStart={controls.pause}
              classDoubtCount={classmateDoubts.length}
              onOpenClassDoubts={() => setClassDoubtsSheetOpen(true)}
            />
          </div>
        </div>
        {hasAudio && <audio {...audioProps} />}
        <DoubtSheet
          open={doubtSheetOpen && usesSheets}
          onOpenChange={setDoubtSheetOpen}
          subject={subject}
          teacherName={lecture.teacherName}
          textSize={textSize}
          onHear={hear}
          onOutcome={recordOutcome}
          onAskSimpler={askAboutLine}
          onRetry={askFlow.retry}
        />
        <ClassDoubtsSheet
          open={classDoubtsSheetOpen && usesSheets}
          onOpenChange={setClassDoubtsSheetOpen}
          classDoubts={classmateDoubts}
          onSelect={selectFromClassDoubts}
        />
      </div>
      <DoubtsPanel
        tab={panelTab}
        onTabChange={setPanelTab}
        teacherName={lecture.teacherName}
        textSize={textSize}
        subject={subject}
        myQuestions={myQuestions.map((question) => withOutcome(question, outcomes))}
        classDoubts={classmateDoubts}
        onSelectMine={(id) => select({ kind: "mine", id })}
        onSelectClassmate={(id) => select({ kind: "classmate", id })}
        onClose={() => setSelection(null)}
        onHear={hear}
        onOutcome={recordOutcome}
        onAskSimpler={askAboutLine}
        practice={practiceCard}
        onRetry={askFlow.retry}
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
