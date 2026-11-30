import { useRef, type ReactNode } from "react";
import type { TextSize } from "@/contracts/enums";
import type { TeacherReply } from "@/contracts/doubts";
import type { LineRef } from "@/contracts/lines";
import type { MyQuestion } from "@/contracts/student";
import { formatClock } from "@/app/_shared/format";
import { Button } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
import { IconButton } from "@/components/ui/icon-button";
import { PulseDots } from "@/components/ui/loading-dots";
import { SectionLabel } from "@/components/ui/section-label";
import { useMessages } from "@/i18n/i18n-provider";
import {
  answerSize,
  look,
  quoteSize,
  type DoubtCardVariant,
} from "./doubt-card-look";
import type { DoubtActions, DoubtSubject } from "./doubt-subject";
import { Note, OwnQuestionActions, StatusPill } from "./own-question-actions";
import { PlayLineButton } from "./play-line-button";
import { RemoveSharedDoubt } from "./remove-shared-doubt";
import { VoteButton } from "./vote-button";

export type { DoubtCardVariant } from "./doubt-card-look";

type DoubtCardProps = {
  subject: DoubtSubject;
  variant: DoubtCardVariant;
  titleId: string;
  teacherName: string;
  textSize: TextSize;
  actions: DoubtActions;
  onClose: () => void;
  onAskClass: (question: MyQuestion) => void;
};

/**
 * The answer area is a polite live region that stays mounted from "looking through" to the answer or failure, so screen
 * readers read the outcome. The card itself is never remounted for a new subject, which would recreate the region.
 * Each block says whose words it holds: Echo's explanation, the teacher's reply, or the lecture's own line. A classmate
 * never sees anyone's explanation from Echo.
 */
export function DoubtCard({
  subject,
  variant,
  titleId,
  teacherName,
  textSize,
  actions,
  onClose,
  onAskClass,
}: DoubtCardProps) {
  const { doubts } = useMessages();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const styles = look[variant];
  const Heading = variant === "sheet" ? "h2" : "h3";
  const { text, contextLine, citedLine } = shownQuestion(subject);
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
      <Heading
        ref={headingRef}
        id={titleId}
        tabIndex={-1}
        className={styles.question}
      >
        {text}
      </Heading>
      {contextLine && contextLine.id !== citedLine?.id && (
        <div className={styles.context}>
          <p className="pb-1 text-12 font-semibold text-ink-soft">
            {doubts.askedHere}
          </p>
          <p>
            <span className="box-decoration-clone bg-highlight px-0.75 py-0.5">
              {contextLine.text}
            </span>
          </p>
        </div>
      )}
      <div aria-live="polite" className="flex flex-col gap-3 empty:hidden">
        {subject.kind === "mine-loading" && (
          <p
            className={cx(
              "flex items-center gap-2.5 text-ink-soft",
              styles.loading,
            )}
          >
            <PulseDots />
            {doubts.lookingThrough(teacherName)}
          </p>
        )}
        {subject.kind === "mine-failed" && (
          <p className={answerSize[textSize]}>{subject.message}</p>
        )}
        {subject.kind === "mine" &&
          [subject.thread.root, ...subject.thread.followUps].map(
            (question, index) => (
              <AnswerBlock
                key={question.id}
                label={answerLabel(question, index > 0, doubts)}
              >
                <p className={answerSize[textSize]}>{question.answer}</p>
              </AnswerBlock>
            ),
          )}
      </div>
      {subject.kind === "mine-failed" && (
        <Button
          variant="outline"
          size={styles.retrySize}
          className="self-start"
          onClick={() => {
            actions.onRetry();
            headingRef.current?.focus();
          }}
        >
          {doubts.tryAgain}
        </Button>
      )}
      {citedLine && (
        <AnswerBlock label={doubts.fromLecture}>
          <figure className="flex flex-col gap-2.5 rounded-control border border-paper-edge bg-paper p-3">
            <blockquote
              className={cx("text-transcript-ink", quoteSize[textSize])}
            >
              {citedLine.text}
            </blockquote>
            <PlayLineButton
              variant={variant}
              label={doubts.hearFromClass}
              meta={doubts.hearMeta(
                formatClock(citedLine.startMs),
                teacherName,
              )}
              onClick={() => actions.onHear(citedLine)}
            />
          </figure>
        </AnswerBlock>
      )}
      {subject.kind === "mine" && (
        <>
          {subject.thread.root.teacherReply && (
            <TeacherReplyBlock
              label={doubts.teacherReplied}
              reply={subject.thread.root.teacherReply}
              textSize={textSize}
            >
              <Button
                variant="quiet"
                size={36}
                className="self-start"
                onClick={() => actions.onAskAgain(subject.thread.root)}
              >
                {doubts.askAgain}
              </Button>
            </TeacherReplyBlock>
          )}
          <OwnQuestionActions
            key={subject.thread.root.id}
            thread={subject.thread}
            variant={variant}
            onHear={actions.onHear}
            onOutcome={actions.onOutcome}
            onAskSimpler={actions.onAskSimpler}
            onAskClass={onAskClass}
            closeSheet={variant === "sheet" ? onClose : undefined}
          />
        </>
      )}
      {subject.kind === "classmate" && (
        <>
          {subject.doubt.teacherReply && (
            <TeacherReplyBlock
              label={doubts.fromTeacher}
              reply={subject.doubt.teacherReply}
              textSize={textSize}
            />
          )}
          {subject.doubt.cleared ? (
            <StatusPill standing="takenUp" />
          ) : subject.doubt.postedByMe ? (
            <div className="flex flex-col gap-2">
              <p className="text-14 font-medium text-ink-soft">
                {doubts.yourDoubtVotes(subject.doubt.voteCount)}
              </p>
              <RemoveSharedDoubt
                key={subject.doubt.id}
                doubtId={subject.doubt.id}
                hasTeacherReply={subject.doubt.teacherReply !== null}
                variant={variant}
                onRemoved={onClose}
              />
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <VoteButton
                key={subject.doubt.id}
                doubt={subject.doubt}
                variant={variant}
              />
              <Note>{doubts.voteNote}</Note>
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** The question heading the card, where it was asked, and the line Echo verified; a thread shows its first question. */
function shownQuestion(subject: DoubtSubject): {
  text: string;
  contextLine: LineRef | null;
  citedLine: LineRef | null;
} {
  switch (subject.kind) {
    case "mine": {
      const { text, contextLine, citedLine } = subject.thread.root;
      return { text, contextLine, citedLine };
    }
    case "classmate":
      return {
        text: subject.doubt.text,
        contextLine: null,
        citedLine: subject.doubt.citedLine,
      };
    default:
      return {
        text: subject.text,
        contextLine: subject.contextLine,
        citedLine: null,
      };
  }
}

type DoubtsCopy = ReturnType<typeof useMessages>["doubts"];

/** A missing line means Echo found no support in the lecture; the label then says why, never that the lecture lacks it. */
function answerLabel(
  question: MyQuestion,
  isFollowUp: boolean,
  doubts: DoubtsCopy,
): string {
  if (question.citedLine === null) {
    return question.abstainReason === "captions_incomplete"
      ? doubts.abstainCaptionsIncomplete
      : doubts.abstainNoMatch;
  }
  return isFollowUp ? doubts.simplerExplanation : doubts.echoExplanation;
}

function AnswerBlock({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <SectionLabel>{label}</SectionLabel>
      {children}
    </div>
  );
}

type TeacherReplyBlockProps = {
  label: string;
  reply: TeacherReply;
  textSize: TextSize;
  children?: ReactNode;
};

function TeacherReplyBlock({
  label,
  reply,
  textSize,
  children,
}: TeacherReplyBlockProps) {
  return (
    <div className="flex flex-col gap-2 rounded-control border border-line bg-surface px-3.5 py-3">
      <SectionLabel>{label}</SectionLabel>
      <p className={cx("whitespace-pre-line", answerSize[textSize])}>
        {reply.text}
      </p>
      {children}
    </div>
  );
}
