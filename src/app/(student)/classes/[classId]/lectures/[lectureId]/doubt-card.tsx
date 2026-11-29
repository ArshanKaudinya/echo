import { useRef, type ReactNode } from "react";
import type { TextSize } from "@/contracts/enums";
import type { LineRef } from "@/contracts/lines";
import { QuestionText } from "@/contracts/questions";
import type { MyQuestion } from "@/contracts/student";
import { formatClock } from "@/app/_shared/format";
import { Button } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
import { IconButton } from "@/components/ui/icon-button";
import { PulseDots } from "@/components/ui/loading-dots";
import { Pill, type PillVariant } from "@/components/ui/pill";
import { SectionLabel } from "@/components/ui/section-label";
import { useMessages } from "@/i18n/i18n-provider";
import { questionStanding, type QuestionStanding } from "../../doubts/question-standing";
import type { DoubtSubject } from "./doubt-subject";
import { useQuestionOutcome } from "./use-question-outcome";
import { VoteButton } from "./vote-button";

export type DoubtCardVariant = "sheet" | "panel";

type AskSimpler = (question: string, contextLine: LineRef | null) => void;

type DoubtCardProps = {
  subject: DoubtSubject;
  variant: DoubtCardVariant;
  titleId: string;
  teacherName: string;
  textSize: TextSize;
  onHear: (line: LineRef) => void;
  onClose: () => void;
  onOutcome: (question: MyQuestion) => void;
  onAskSimpler: AskSimpler;
  onAskClass: (question: MyQuestion) => void;
  onRetry: () => void;
};

const look = {
  sheet: {
    card: "flex flex-col gap-4 px-5 pt-2 pb-5.5",
    question: "font-serif text-20 leading-6.75 font-semibold",
    context: "rounded-control border border-paper-edge bg-paper px-3 py-2.5 text-15 leading-5.75",
    loading: "py-2 text-16",
    hear: "gap-3 rounded-menu px-3 py-2.5",
    hearCircle: "size-10",
    hearTriangle: "border-y-7 border-l-11",
    hearLabel: "text-15",
    retrySize: 48,
    buttonSize: 52,
    note: "text-center",
  },
  panel: {
    card: "flex flex-col gap-3 rounded-menu border border-line bg-canvas p-4",
    question: "text-17 leading-5.75 font-semibold",
    context: "text-14 leading-5.5 text-context-ink",
    loading: "text-15",
    hear: "gap-2.5 rounded-control py-2 pr-3 pl-2 hover:border-ink",
    hearCircle: "size-9",
    hearTriangle: "border-y-6 border-l-10",
    hearLabel: "text-14",
    retrySize: 44,
    buttonSize: 44,
    note: "",
  },
} as const;

const answerSize: Record<TextSize, string> = {
  S: "text-15 leading-6",
  M: "text-17 leading-6.75",
  L: "text-19 leading-7.5",
};

const quoteSize: Record<TextSize, string> = {
  S: "text-14 leading-5.5",
  M: "text-15 leading-5.75",
  L: "text-17 leading-6.5",
};

type SettledStanding = Extract<QuestionStanding, "understood" | "inClassDoubts" | "takenUp">;

const standingPill: Record<SettledStanding, { variant: PillVariant; message: "pillUnderstood" | "pillInClassDoubts" | "pillTakenUp" }> = {
  understood: { variant: "success", message: "pillUnderstood" },
  inClassDoubts: { variant: "highlight", message: "pillInClassDoubts" },
  takenUp: { variant: "success", message: "pillTakenUp" },
};

function isSettled(standing: QuestionStanding): standing is SettledStanding {
  return standing in standingPill;
}

/**
 * The answer area is a polite live region that stays mounted from "looking through" to the answer or failure, so screen
 * readers read the outcome. The card itself is never remounted for a new subject, which would recreate the region.
 * Only a cited line is quoted and offered as "Hear it from class"; an uncited answer is shown as not in this lecture.
 */
export function DoubtCard({
  subject,
  variant,
  titleId,
  teacherName,
  textSize,
  onHear,
  onClose,
  onOutcome,
  onAskSimpler,
  onAskClass,
  onRetry,
}: DoubtCardProps) {
  const { doubts } = useMessages();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const styles = look[variant];
  const Heading = variant === "sheet" ? "h2" : "h3";
  const text = subject.kind === "mine" ? subject.question.text : subject.kind === "classmate" ? subject.doubt.text : subject.text;
  const contextLine = contextLineOf(subject);
  const citedLine = citedLineOf(subject);
  const notCovered = subject.kind === "mine" && subject.question.citedLine === null;
  const answer = answerOf(subject);
  const label =
    subject.kind === "classmate" && !subject.doubt.postedByMe
      ? doubts.classmateAsked
      : contextLine
        ? doubts.youAskedAt(formatClock(contextLine.startMs))
        : doubts.youAsked;

  return (
    <div className={styles.card}>
      {variant === "panel" ? (
        <div className="flex items-center justify-between gap-2 text-ink-soft">
          <SectionLabel>{label}</SectionLabel>
          <IconButton label={doubts.close} size={28} onClick={onClose}>
            <span aria-hidden="true">✕</span>
          </IconButton>
        </div>
      ) : (
        <SectionLabel>{label}</SectionLabel>
      )}
      <Heading ref={headingRef} id={titleId} tabIndex={-1} className={styles.question}>
        {text}
      </Heading>
      {contextLine && contextLine.id !== citedLine?.id && (
        <div className={styles.context}>
          <p className="pb-1 text-12 font-semibold text-ink-soft">{doubts.askedHere}</p>
          <p>
            <span className="box-decoration-clone bg-highlight px-0.75 py-0.5">{contextLine.text}</span>
          </p>
        </div>
      )}
      <div aria-live="polite" className="flex flex-col gap-1 empty:hidden">
        {subject.kind === "mine-loading" ? (
          <p className={cx("flex items-center gap-2.5 text-ink-soft", styles.loading)}>
            <PulseDots />
            {doubts.lookingThrough(teacherName)}
          </p>
        ) : (
          <>
            {notCovered && <p className="text-14 font-semibold text-ink-soft">{doubts.notInLecture}</p>}
            {answer && <p className={answerSize[textSize]}>{answer}</p>}
          </>
        )}
      </div>
      {subject.kind === "mine-failed" && (
        <Button
          variant="outline"
          size={styles.retrySize}
          className="self-start"
          onClick={() => {
            onRetry();
            headingRef.current?.focus();
          }}
        >
          {doubts.tryAgain}
        </Button>
      )}
      {citedLine && (
        <figure className="flex flex-col gap-2.5 rounded-control border border-paper-edge bg-paper p-3">
          <blockquote className={cx("text-transcript-ink", quoteSize[textSize])}>{citedLine.text}</blockquote>
          <PlayLineButton
            variant={variant}
            label={doubts.hearFromClass}
            meta={doubts.hearMeta(formatClock(citedLine.startMs), teacherName)}
            onClick={() => onHear(citedLine)}
          />
        </figure>
      )}
      {subject.kind === "mine" && (
        <OwnQuestionActions
          key={subject.question.id}
          question={subject.question}
          variant={variant}
          onHear={onHear}
          onOutcome={onOutcome}
          onAskSimpler={onAskSimpler}
          onAskClass={onAskClass}
          closeSheet={variant === "sheet" ? onClose : undefined}
        />
      )}
      {subject.kind === "classmate" &&
        (subject.doubt.cleared ? (
          <StatusPill standing="takenUp" />
        ) : subject.doubt.postedByMe ? (
          <p className="text-14 font-medium text-ink-soft">{doubts.yourDoubtVotes(subject.doubt.voteCount)}</p>
        ) : (
          <div className="flex flex-col gap-2">
            <VoteButton key={subject.doubt.id} doubt={subject.doubt} variant={variant} />
            <Note>{doubts.voteNote}</Note>
          </div>
        ))}
    </div>
  );
}

function contextLineOf(subject: DoubtSubject): LineRef | null {
  if (subject.kind === "classmate") return null;
  return subject.kind === "mine" ? subject.question.contextLine : subject.contextLine;
}

function citedLineOf(subject: DoubtSubject): LineRef | null {
  if (subject.kind === "mine") return subject.question.citedLine;
  if (subject.kind === "classmate") return subject.doubt.citedLine;
  return null;
}

function answerOf(subject: DoubtSubject): string | null {
  if (subject.kind === "mine-loading") return null;
  if (subject.kind === "mine-failed") return subject.message;
  return subject.kind === "mine" ? subject.question.answer : subject.doubt.answer;
}

type PlayLineButtonProps = { variant: DoubtCardVariant; label: string; meta: string; onClick: () => void };

function PlayLineButton({ variant, label, meta, onClick }: PlayLineButtonProps) {
  const styles = look[variant];
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx("flex items-center border border-control-edge bg-surface text-left", styles.hear)}
    >
      <span aria-hidden="true" className={cx("grid shrink-0 place-items-center rounded-pill bg-ink", styles.hearCircle)}>
        <span className={cx("ml-0.75 size-0 border-y-transparent border-l-paper", styles.hearTriangle)} />
      </span>
      <span className="flex flex-col">
        <span className={cx("font-semibold", styles.hearLabel)}>{label}</span>
        <span className="text-13 text-ink-soft">{meta}</span>
      </span>
    </button>
  );
}

function StatusPill({ standing }: { standing: SettledStanding }) {
  const { doubts } = useMessages();
  const { variant, message } = standingPill[standing];
  return (
    <Pill variant={variant} size={13} className="self-start">
      {doubts[message]}
    </Pill>
  );
}

function Note({ className, children }: { className?: string; children: ReactNode }) {
  return <p className={cx("text-13 leading-4.5 text-ink-soft", className)}>{children}</p>;
}

type OwnQuestionActionsProps = {
  question: MyQuestion;
  variant: DoubtCardVariant;
  onHear: (line: LineRef) => void;
  onOutcome: (question: MyQuestion) => void;
  onAskSimpler: AskSimpler;
  onAskClass: (question: MyQuestion) => void;
  closeSheet: (() => void) | undefined;
};

/** What the student can do next with their own question; "Still unclear" stays private until they ask their class. */
function OwnQuestionActions({
  question,
  variant,
  onHear,
  onOutcome,
  onAskSimpler,
  onAskClass,
  closeSheet,
}: OwnQuestionActionsProps) {
  const { doubts } = useMessages();
  const standing = questionStanding(question);
  if (isSettled(standing)) return <StatusPill standing={standing} />;

  const { buttonSize, note } = look[variant];
  const { contextLine } = question;
  const askClassButton = (
    <Button variant="outline" size={buttonSize} onClick={() => onAskClass(question)}>
      {doubts.askClass}
    </Button>
  );

  if (question.citedLine === null) {
    return (
      <div className="flex flex-col gap-2">
        {contextLine && (
          <PlayLineButton
            variant={variant}
            label={doubts.replayAskedLine}
            meta={formatClock(contextLine.startMs)}
            onClick={() => onHear(contextLine)}
          />
        )}
        {askClassButton}
      </div>
    );
  }
  if (standing === "answered") {
    return <RateAnswer question={question} variant={variant} onOutcome={onOutcome} closeSheet={closeSheet} />;
  }
  const simplerQuestion = doubts.simplerQuestion(question.text).slice(0, QuestionText.maxLength ?? undefined);
  return (
    <div className="flex flex-col gap-2">
      <Note className={note}>{doubts.unclearChoices}</Note>
      <Button variant="primary" size={buttonSize} onClick={() => onAskSimpler(simplerQuestion, contextLine)}>
        {doubts.trySimpler}
      </Button>
      {askClassButton}
    </div>
  );
}

type RateAnswerProps = {
  question: MyQuestion;
  variant: DoubtCardVariant;
  onOutcome: (question: MyQuestion) => void;
  closeSheet: (() => void) | undefined;
};

function RateAnswer({ question, variant, onOutcome, closeSheet }: RateAnswerProps) {
  const { doubts } = useMessages();
  const { pendingOutcome, failed, submit } = useQuestionOutcome({ onOutcome, closeSheet });
  const { buttonSize, note } = look[variant];

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex gap-2">
        <Button
          variant="primary"
          size={buttonSize}
          className="flex-1"
          pending={pendingOutcome === "understood"}
          disabled={pendingOutcome !== null}
          onClick={() => submit(question.id, "understood")}
        >
          {doubts.gotIt}
        </Button>
        <Button
          variant="outline"
          size={buttonSize}
          className="flex-1"
          pending={pendingOutcome === "still_unclear"}
          disabled={pendingOutcome !== null}
          onClick={() => submit(question.id, "still_unclear")}
        >
          {doubts.stillUnclear}
        </Button>
      </div>
      {failed && (
        <p role="alert" className={cx("text-14 text-danger", note)}>
          {doubts.outcomeFailed}
        </p>
      )}
      <Note className={note}>{doubts.unclearNote}</Note>
    </div>
  );
}
