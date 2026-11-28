"use client";

import type { ReactNode } from "react";
import { QuestionText, type AnswerReference } from "@/contracts/questions";
import { KeyNotSetNotice } from "@/components/key-not-set-notice";
import {
  CHECKED_BY_TEACHER_BADGE,
  DECLINED_TEXTBOOK_LINE,
  NOT_COVERED_LINE,
  NOT_FROM_CLASS_BADGE,
  POST_DOUBT_PROMPT,
  POSTED_DOUBT_LINE,
  PRIVATE_DOUBT_LINE,
  QUEUED_OFFLINE_LINE,
  TEACHER_ANSWER_BADGE,
  didYouMeanPrompt,
  noVoiceLine,
} from "./ask-copy";
import { echoBubble, studentBubble } from "./bubble-styles";
import { arrangeReferences } from "./builds-on";
import type { AskedQuestion, DoubtOffer, PromptKind, SpokenAnswer } from "./conversation";
import type { ReplyIntent } from "./reply-intent";
import type { SpeechLanguage } from "./speech-language";
import type { PlaybackStatus } from "./use-lecture-playback";
import { formatClock, formatDayMonth } from "@/app/_shared/format";

const chip =
  "min-h-11 rounded-full border border-accent/40 bg-paper-raised px-5 text-sm font-medium text-accent-deep hover:bg-accent-soft disabled:cursor-not-allowed disabled:opacity-60";

type Choice = { label: string; onChoose: () => void };

export function QuestionEntry({
  entryId,
  question,
  openPrompt,
  isSpeaking,
  playback,
  voicelessLanguage,
  onStopSpeaking,
  onPlayReference,
  onDraftChange,
  onAskAgain,
  onAnswerPrompt,
  onChooseCandidate,
}: {
  entryId: number;
  question: AskedQuestion;
  /** The conversation's open prompt, when it belongs to this question. */
  openPrompt: PromptKind | null;
  isSpeaking: boolean;
  playback: { key: string; status: PlaybackStatus } | null;
  /** Set when the answer's language has no voice on this phone. */
  voicelessLanguage: SpeechLanguage | null;
  onStopSpeaking: () => void;
  onPlayReference: (key: string, reference: AnswerReference) => void;
  onDraftChange: (draft: string) => void;
  onAskAgain: () => void;
  onAnswerPrompt: (intent: Exclude<ReplyIntent, "wrong">, said: string) => void;
  onChooseCandidate: (candidate: string) => void;
}) {
  const { reply, clarification, doubt } = question;
  const edited = question.draft.trim() !== "" && question.draft.trim() !== question.askedText;
  const inFlight = reply.status === "waiting" || reply.status === "queued";
  const canAskAgain = !inFlight && openPrompt !== "did_you_mean" && (edited || reply.status === "unsent");
  const yesOrNo: Choice[] = [
    { label: "Yes", onChoose: () => onAnswerPrompt("yes", "Yes") },
    { label: "No", onChoose: () => onAnswerPrompt("no", "No") },
  ];

  return (
    <div className="space-y-3">
      <div className="flex flex-col items-end gap-2">
        {question.followUp ? (
          <p onClick={onStopSpeaking} className={studentBubble}>
            {question.askedText}
          </p>
        ) : (
          <>
            <label htmlFor={`question-${entryId}`} className="sr-only">
              Your question
            </label>
            <textarea
              id={`question-${entryId}`}
              value={question.draft}
              onChange={(event) => onDraftChange(event.target.value)}
              onFocus={onStopSpeaking}
              maxLength={QuestionText.maxLength ?? undefined}
              rows={2}
              className={`${studentBubble} w-full resize-none field-sizing-content text-ink focus:ring-2 focus:ring-accent focus:outline-none`}
            />
            {canAskAgain && (
              <button type="button" onClick={onAskAgain} className={chip}>
                {reply.status === "unsent" ? "Ask" : "Ask again"}
              </button>
            )}
          </>
        )}
      </div>

      {clarification && (
        <PromptExchange
          line={didYouMeanPrompt(clarification.ambiguity.candidates)}
          choices={
            openPrompt === "did_you_mean"
              ? [
                  ...clarification.ambiguity.candidates.map((candidate) => ({
                    label: candidate,
                    onChoose: () => onChooseCandidate(candidate),
                  })),
                  { label: "No", onChoose: () => onAnswerPrompt("no", "No") },
                ]
              : null
          }
          said={clarification.said}
        />
      )}

      {reply.status === "queued" && <p className={`${echoBubble} text-ink-soft`}>{QUEUED_OFFLINE_LINE}</p>}
      {reply.status === "waiting" && <p className={`${echoBubble} text-ink-soft`}>Thinking…</p>}

      {reply.status === "failed" &&
        (reply.failure.code === "key_not_set" ? (
          <KeyNotSetNotice title="Key not set">{reply.failure.message}</KeyNotSetNotice>
        ) : (
          <div className={`${echoBubble} space-y-2`}>
            <p>{reply.failure.message}</p>
            <button type="button" onClick={onAskAgain} className={chip}>
              Try again
            </button>
          </div>
        ))}

      {reply.status === "not_covered" && (
        <PromptExchange
          line={NOT_COVERED_LINE}
          choices={openPrompt === "textbook" ? yesOrNo : null}
          said={reply.textbook.status === "offered" ? null : reply.textbook.said}
        >
          {reply.textbook.status === "offered" && reply.textbook.error && (
            <p className="text-sm text-danger">{reply.textbook.error}</p>
          )}
          {reply.textbook.status === "fetching" && <p className={`${echoBubble} text-ink-soft`}>Answering…</p>}
          {reply.textbook.status === "declined" && <p className={echoBubble}>{DECLINED_TEXTBOOK_LINE}</p>}
        </PromptExchange>
      )}

      {reply.status === "answered" && (
        <AnswerBubble
          entryId={entryId}
          answer={reply.answer}
          isSpeaking={isSpeaking}
          playback={playback}
          voicelessLanguage={voicelessLanguage}
          onStopSpeaking={onStopSpeaking}
          onPlayReference={onPlayReference}
        />
      )}

      {doubt && (
        <PromptExchange
          line={POST_DOUBT_PROMPT}
          choices={
            openPrompt !== "post_doubt"
              ? null
              : doubt.status === "failed"
                ? [{ label: "Try again", onChoose: () => onAnswerPrompt("yes", doubt.said) }]
                : yesOrNo
          }
          said={doubt.status === "offered" ? null : doubt.said}
        >
          <DoubtOutcome doubt={doubt} />
        </PromptExchange>
      )}
    </div>
  );
}

function PromptExchange({
  line,
  choices,
  said,
  children,
}: {
  line: string;
  /** Null once the prompt is answered or has lapsed. */
  choices: Choice[] | null;
  said: string | null;
  children?: ReactNode;
}) {
  return (
    <>
      <div className={`${echoBubble} space-y-3`}>
        <p>{line}</p>
        {choices && (
          <div className="flex flex-wrap gap-2">
            {choices.map((choice) => (
              <button key={choice.label} type="button" onClick={choice.onChoose} className={chip}>
                {choice.label}
              </button>
            ))}
          </div>
        )}
      </div>
      {said && (
        <div className="flex justify-end">
          <p className={studentBubble}>{said}</p>
        </div>
      )}
      {children}
    </>
  );
}

function DoubtOutcome({ doubt }: { doubt: DoubtOffer }) {
  switch (doubt.status) {
    case "offered":
      return null;
    case "posting":
      return <p className={`${echoBubble} text-ink-soft`}>Posting…</p>;
    case "posted":
      return <p className={echoBubble}>{POSTED_DOUBT_LINE}</p>;
    case "declined":
      return <p className={echoBubble}>{PRIVATE_DOUBT_LINE}</p>;
    case "failed":
      return <p className={`${echoBubble} text-danger`}>{doubt.message}</p>;
  }
}

const TEACHER_BADGE_STYLE = "bg-accent-soft text-accent-deep";

function badgeOf(answer: SpokenAnswer): { label: string; className: string } | null {
  switch (answer.kind) {
    case "from_class":
      return answer.checkedByTeacher ? { label: CHECKED_BY_TEACHER_BADGE, className: TEACHER_BADGE_STYLE } : null;
    case "from_teacher":
      return { label: TEACHER_ANSWER_BADGE, className: TEACHER_BADGE_STYLE };
    case "from_textbook":
      return { label: NOT_FROM_CLASS_BADGE, className: "bg-paper-deep text-ink-soft" };
  }
}

function AnswerBubble({
  entryId,
  answer,
  isSpeaking,
  playback,
  voicelessLanguage,
  onStopSpeaking,
  onPlayReference,
}: {
  entryId: number;
  answer: SpokenAnswer;
  isSpeaking: boolean;
  playback: { key: string; status: PlaybackStatus } | null;
  voicelessLanguage: SpeechLanguage | null;
  onStopSpeaking: () => void;
  onPlayReference: (key: string, reference: AnswerReference) => void;
}) {
  const badge = badgeOf(answer);
  const arranged = answer.kind === "from_class" ? arrangeReferences(answer.references) : null;

  return (
    <div onClick={onStopSpeaking} className={`${echoBubble} space-y-3`}>
      {badge && (
        <span
          className={`inline-block rounded-full px-3 py-1 text-xs font-semibold tracking-wide uppercase ${badge.className}`}
        >
          {badge.label}
        </span>
      )}
      {voicelessLanguage && <p className="text-sm text-ink-soft">{noVoiceLine(voicelessLanguage)}</p>}
      <p>{answer.text}</p>
      {isSpeaking && (
        <button type="button" onClick={onStopSpeaking} className="text-sm font-medium text-accent-deep underline">
          Speaking · tap to stop
        </button>
      )}
      {arranged && (
        <ul aria-label="From your class" className="space-y-2">
          {arranged.references.map((reference, index) => {
            const key = `${entryId}:${reference.segmentId}`;
            return (
              <li key={key} className="space-y-2">
                {index === 1 && arranged.buildsOnLine && <p className="text-sm text-ink-soft">{arranged.buildsOnLine}</p>}
                <ReferenceCard
                  reference={reference}
                  status={playback?.key === key ? playback.status : null}
                  onToggle={() => onPlayReference(key, reference)}
                />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function ReferenceCard({
  reference,
  status,
  onToggle,
}: {
  reference: AnswerReference;
  status: PlaybackStatus | null;
  onToggle: () => void;
}) {
  const time = formatClock(reference.startMs);
  const isPlaying = status === "playing";

  return (
    <div className="flex items-center gap-3 rounded-2xl border border-line bg-paper px-3 py-2">
      <button
        type="button"
        onClick={onToggle}
        aria-label={isPlaying ? `Pause the class at ${time}` : `Play the class from ${time}`}
        className="flex size-11 shrink-0 items-center justify-center rounded-full bg-accent text-paper hover:bg-accent-deep"
      >
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="size-5">
          {isPlaying ? <path d="M7 5h4v14H7zM13 5h4v14h-4z" /> : <path d="M8 5v14l11-7z" />}
        </svg>
      </button>
      <div className="min-w-0 text-sm">
        <p className="truncate font-semibold">{reference.lectureTopic}</p>
        <p className="text-ink-soft">
          {formatDayMonth(reference.lectureStartedAt)} · {time}
          {status === "loading" && " · Loading…"}
        </p>
        {status === "failed" && <p className="text-danger">Couldn&apos;t play this part of the class.</p>}
      </div>
    </div>
  );
}
