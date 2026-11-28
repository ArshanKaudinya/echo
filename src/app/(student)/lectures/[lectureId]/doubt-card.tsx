import { useRef, type ReactNode } from "react";
import type { LineRef } from "@/contracts/lines";
import type { MyQuestion, MyQuestionStatus } from "@/contracts/student";
import { formatClock } from "@/app/_shared/format";
import { Button } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
import { IconButton } from "@/components/ui/icon-button";
import { PulseDots } from "@/components/ui/loading-dots";
import { Pill, type PillVariant } from "@/components/ui/pill";
import { SectionLabel } from "@/components/ui/section-label";
import { useMessages } from "@/i18n/i18n-provider";
import type { DoubtSubject } from "./doubt-subject";
import { useQuestionOutcome } from "./use-question-outcome";
import { VoteButton } from "./vote-button";

export type DoubtCardVariant = "sheet" | "panel";

type SettledStatus = Exclude<MyQuestionStatus, "answered">;

type DoubtCardProps = {
  subject: DoubtSubject;
  variant: DoubtCardVariant;
  titleId: string;
  teacherName: string;
  onHear: (line: LineRef) => void;
  onClose: () => void;
  onOutcome: (question: MyQuestion) => void;
  onRetry: () => void;
};

const look = {
  sheet: {
    card: "flex flex-col gap-4 px-5 pt-2 pb-5.5",
    question: "font-serif text-20 leading-6.75 font-semibold",
    context: "rounded-control border border-paper-edge bg-paper px-3 py-2.5 text-15 leading-5.75",
    loading: "py-2 text-16",
    answer: "text-17 leading-6.75",
    hear: "gap-3 rounded-menu px-3 py-2.5",
    hearCircle: "size-10",
    hearTriangle: "border-y-7 border-l-11",
    hearLabel: "text-15",
    rateSize: 52,
    note: "text-center",
  },
  panel: {
    card: "flex flex-col gap-3 rounded-menu border border-line bg-canvas p-4",
    question: "text-17 leading-5.75 font-semibold",
    context: "text-14 leading-5.5 text-context-ink",
    loading: "text-15",
    answer: "text-16 leading-6.5",
    hear: "gap-2.5 rounded-control py-2 pr-3 pl-2 hover:border-ink",
    hearCircle: "size-9",
    hearTriangle: "border-y-6 border-l-10",
    hearLabel: "text-14",
    rateSize: 44,
    note: "",
  },
} as const;

const statusPill: Record<SettledStatus, { variant: PillVariant; message: "pillUnderstood" | "pillInClassDoubts" | "pillTakenUp" }> = {
  resolved: { variant: "success", message: "pillUnderstood" },
  unclear: { variant: "highlight", message: "pillInClassDoubts" },
  cleared: { variant: "success", message: "pillTakenUp" },
};

/**
 * The answer area is a polite live region that stays mounted from "looking through" to the answer or failure, so screen
 * readers read the outcome. The card itself is never remounted for a new subject, which would recreate the region.
 */
export function DoubtCard({ subject, variant, titleId, teacherName, onHear, onClose, onOutcome, onRetry }: DoubtCardProps) {
  const { doubts } = useMessages();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const styles = look[variant];
  const Heading = variant === "sheet" ? "h2" : "h3";
  const text = subject.kind === "mine" ? subject.question.text : subject.kind === "classmate" ? subject.doubt.text : subject.text;
  const contextLine = contextLineOf(subject);
  const hearLine = hearLineOf(subject);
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
      {contextLine && (
        <p className={styles.context}>
          <span className="box-decoration-clone bg-highlight px-0.75 py-0.5">{contextLine.text}</span>
        </p>
      )}
      <div aria-live="polite" className="empty:hidden">
        {subject.kind === "mine-loading" ? (
          <p className={cx("flex items-center gap-2.5 text-ink-soft", styles.loading)}>
            <PulseDots />
            {doubts.lookingThrough(teacherName)}
          </p>
        ) : (
          answer && <p className={styles.answer}>{answer}</p>
        )}
      </div>
      {subject.kind === "mine-failed" && (
        <Button
          variant="outline"
          size={variant === "sheet" ? 48 : 44}
          className="self-start"
          onClick={() => {
            onRetry();
            headingRef.current?.focus();
          }}
        >
          {doubts.tryAgain}
        </Button>
      )}
      {hearLine && (
        <button
          type="button"
          onClick={() => onHear(hearLine)}
          className={cx("flex items-center border border-control-edge bg-surface text-left", styles.hear)}
        >
          <span aria-hidden="true" className={cx("grid shrink-0 place-items-center rounded-pill bg-ink", styles.hearCircle)}>
            <span className={cx("ml-0.75 size-0 border-y-transparent border-l-paper", styles.hearTriangle)} />
          </span>
          <span className="flex flex-col">
            <span className={cx("font-semibold", styles.hearLabel)}>{doubts.hearFromClass}</span>
            <span className="text-13 text-ink-soft">{doubts.hearMeta(formatClock(hearLine.startMs), teacherName)}</span>
          </span>
        </button>
      )}
      {subject.kind === "mine" &&
        (subject.question.status === "answered" ? (
          <RateAnswer
            key={subject.question.id}
            question={subject.question}
            variant={variant}
            teacherName={teacherName}
            onOutcome={onOutcome}
            closeSheet={variant === "sheet" ? onClose : undefined}
          />
        ) : (
          <StatusPill status={subject.question.status} />
        ))}
      {subject.kind === "classmate" &&
        (subject.doubt.cleared ? (
          <StatusPill status="cleared" />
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

function hearLineOf(subject: DoubtSubject): LineRef | null {
  if (subject.kind === "mine") return subject.question.citedLine ?? subject.question.contextLine;
  if (subject.kind === "classmate") return subject.doubt.citedLine;
  return null;
}

function answerOf(subject: DoubtSubject): string | null {
  if (subject.kind === "mine-loading") return null;
  if (subject.kind === "mine-failed") return subject.message;
  return subject.kind === "mine" ? subject.question.answer : subject.doubt.answer;
}

function StatusPill({ status }: { status: SettledStatus }) {
  const { doubts } = useMessages();
  const { variant, message } = statusPill[status];
  return (
    <Pill variant={variant} size={13} className="self-start">
      {doubts[message]}
    </Pill>
  );
}

function Note({ className, children }: { className?: string; children: ReactNode }) {
  return <p className={cx("text-13 leading-4.5 text-ink-soft", className)}>{children}</p>;
}

type RateAnswerProps = {
  question: MyQuestion;
  variant: DoubtCardVariant;
  teacherName: string;
  onOutcome: (question: MyQuestion) => void;
  closeSheet: (() => void) | undefined;
};

function RateAnswer({ question, variant, teacherName, onOutcome, closeSheet }: RateAnswerProps) {
  const { doubts } = useMessages();
  const { pendingOutcome, failed, submit } = useQuestionOutcome({ teacherName, onOutcome, closeSheet });
  const size = look[variant].rateSize;

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex gap-2">
        <Button
          variant="primary"
          size={size}
          className="flex-1"
          pending={pendingOutcome === "understood"}
          disabled={pendingOutcome !== null}
          onClick={() => submit(question.id, "understood")}
        >
          {doubts.gotIt}
        </Button>
        <Button
          variant="outline"
          size={size}
          className="flex-1"
          pending={pendingOutcome === "still_unclear"}
          disabled={pendingOutcome !== null}
          onClick={() => submit(question.id, "still_unclear")}
        >
          {doubts.stillUnclear}
        </Button>
      </div>
      {failed && (
        <p role="alert" className={cx("text-14 text-danger", look[variant].note)}>
          {doubts.outcomeFailed}
        </p>
      )}
      <Note className={look[variant].note}>{doubts.unclearNote}</Note>
    </div>
  );
}
