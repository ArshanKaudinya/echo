import type { ReactNode } from "react";
import type { LineRef } from "@/contracts/lines";
import type { MyQuestion } from "@/contracts/student";
import { formatClock } from "@/app/_shared/format";
import { Button } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
import { Pill, type PillVariant } from "@/components/ui/pill";
import { useMessages } from "@/i18n/i18n-provider";
import type { QuestionStanding } from "../../doubts/question-standing";
import { look, type DoubtCardVariant } from "./doubt-card-look";
import { latestOf, threadStanding, type DoubtThread } from "./doubt-thread";
import { PlayLineButton } from "./play-line-button";
import { useQuestionOutcome } from "./use-question-outcome";

type SettledStanding = Extract<QuestionStanding, "understood" | "inClassDoubts" | "takenUp">;

const standingPill: Record<SettledStanding, { variant: PillVariant; message: "pillUnderstood" | "pillInClassDoubts" | "pillTakenUp" }> = {
  understood: { variant: "success", message: "pillUnderstood" },
  inClassDoubts: { variant: "highlight", message: "pillInClassDoubts" },
  takenUp: { variant: "success", message: "pillTakenUp" },
};

function isSettled(standing: QuestionStanding): standing is SettledStanding {
  return standing in standingPill;
}

export function StatusPill({ standing }: { standing: SettledStanding }) {
  const { doubts } = useMessages();
  const { variant, message } = standingPill[standing];
  return (
    <Pill variant={variant} size={13} className="self-start">
      {doubts[message]}
    </Pill>
  );
}

export function Note({ className, children }: { className?: string; children: ReactNode }) {
  return <p className={cx("text-13 leading-4.5 text-ink-soft", className)}>{children}</p>;
}

type OwnQuestionActionsProps = {
  thread: DoubtThread;
  variant: DoubtCardVariant;
  onHear: (line: LineRef) => void;
  onOutcome: (question: MyQuestion) => void;
  onAskSimpler: (thread: DoubtThread) => void;
  onAskClass: (question: MyQuestion) => void;
  closeSheet: (() => void) | undefined;
};

/**
 * What the student can do next with their own question. The newest answer is the one they rate or want simpler; the class
 * is asked the first question. "Still unclear" stays private until they ask their class.
 */
export function OwnQuestionActions({
  thread,
  variant,
  onHear,
  onOutcome,
  onAskSimpler,
  onAskClass,
  closeSheet,
}: OwnQuestionActionsProps) {
  const { doubts } = useMessages();
  const standing = threadStanding(thread);
  if (isSettled(standing)) return <StatusPill standing={standing} />;

  const { buttonSize, note } = look[variant];
  const { root } = thread;
  const latest = latestOf(thread);
  const askClassButton = (
    <Button variant="outline" size={buttonSize} onClick={() => onAskClass(root)}>
      {doubts.askClass}
    </Button>
  );

  if (latest.citedLine === null) {
    return (
      <div className="flex flex-col gap-2">
        {root.contextLine && (
          <PlayLineButton
            variant={variant}
            label={doubts.replayAskedLine}
            meta={formatClock(root.contextLine.startMs)}
            onClick={() => root.contextLine && onHear(root.contextLine)}
          />
        )}
        {askClassButton}
      </div>
    );
  }
  if (standing === "answered") {
    return <RateAnswer key={latest.id} question={latest} variant={variant} onOutcome={onOutcome} closeSheet={closeSheet} />;
  }
  return (
    <div className="flex flex-col gap-2">
      <Note className={note}>{doubts.unclearChoices}</Note>
      <Button variant="primary" size={buttonSize} onClick={() => onAskSimpler(thread)}>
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
