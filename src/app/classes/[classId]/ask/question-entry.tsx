"use client";

import type { FollowUpKind } from "@/contracts/enums";
import { QuestionText, type Answer, type AnswerReference } from "@/contracts/questions";
import { KeyNotSetNotice } from "@/components/key-not-set-notice";
import type { ApiFailure } from "./api-client";
import { DECLINED_TEXTBOOK_LINE, NOT_COVERED_LINE, NOT_FROM_CLASS_BADGE } from "./ask-copy";
import { echoBubble, studentBubble } from "./bubble-styles";
import { formatDayMonth, formatClock } from "../../format";
import type { PlaybackStatus } from "./use-lecture-playback";

type SpokenAnswer = Extract<Answer, { kind: "from_class" | "from_textbook" }>;

export type Reply =
  | { status: "waiting" }
  | { status: "answered"; questionId: string; answer: SpokenAnswer }
  | { status: "not_covered"; questionId: string; offer: "open" | "fetching" | "declined"; error: string | null }
  | { status: "failed"; failure: ApiFailure };

export interface AskedQuestion {
  /** What speech-to-text heard; empty for typed questions and follow-ups. */
  heardText: string;
  draft: string;
  askedText: string;
  followUp: { parentQuestionId: string; kind: FollowUpKind } | null;
  reply: Reply;
}

const chip =
  "min-h-11 rounded-full border border-accent/40 bg-paper-raised px-5 text-sm font-medium text-accent-deep hover:bg-accent-soft disabled:cursor-not-allowed disabled:opacity-60";

export function QuestionEntry({
  entryId,
  question,
  isSpeaking,
  playback,
  onStopSpeaking,
  onPlayReference,
  onDraftChange,
  onAskAgain,
  onTextbookAnswer,
  onDeclineTextbook,
}: {
  entryId: number;
  question: AskedQuestion;
  isSpeaking: boolean;
  playback: { key: string; status: PlaybackStatus } | null;
  onStopSpeaking: () => void;
  onPlayReference: (key: string, reference: AnswerReference) => void;
  onDraftChange: (draft: string) => void;
  onAskAgain: () => void;
  onTextbookAnswer: (questionId: string) => void;
  onDeclineTextbook: (questionId: string) => void;
}) {
  const { reply } = question;
  const edited = question.draft.trim() !== "" && question.draft.trim() !== question.askedText;

  return (
    <div className="space-y-3">
      <div className="flex flex-col items-end gap-2">
        {question.followUp ? (
          <p className={studentBubble}>{question.askedText}</p>
        ) : (
          <>
            <label htmlFor={`question-${entryId}`} className="sr-only">
              Your question
            </label>
            <textarea
              id={`question-${entryId}`}
              value={question.draft}
              onChange={(event) => onDraftChange(event.target.value)}
              maxLength={QuestionText.maxLength ?? undefined}
              rows={2}
              className={`${studentBubble} w-full resize-none field-sizing-content text-ink focus:ring-2 focus:ring-accent focus:outline-none`}
            />
            {edited && reply.status !== "waiting" && (
              <button type="button" onClick={onAskAgain} className={chip}>
                Ask again
              </button>
            )}
          </>
        )}
      </div>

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
        <>
          <div className={`${echoBubble} space-y-3`}>
            <p>{NOT_COVERED_LINE}</p>
            {reply.offer !== "declined" && (
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={reply.offer === "fetching"}
                  onClick={() => onTextbookAnswer(reply.questionId)}
                  className={chip}
                >
                  {reply.offer === "fetching" ? "Answering…" : "Yes"}
                </button>
                <button
                  type="button"
                  disabled={reply.offer === "fetching"}
                  onClick={() => onDeclineTextbook(reply.questionId)}
                  className={chip}
                >
                  No
                </button>
              </div>
            )}
            {reply.error && <p className="text-sm text-danger">{reply.error}</p>}
          </div>
          {reply.offer === "declined" && <p className={echoBubble}>{DECLINED_TEXTBOOK_LINE}</p>}
        </>
      )}

      {reply.status === "answered" && (
        <div onClick={onStopSpeaking} className={`${echoBubble} space-y-3`}>
          {reply.answer.kind === "from_textbook" && (
            <span className="inline-block rounded-full bg-paper-deep px-3 py-1 text-xs font-semibold tracking-wide text-ink-soft uppercase">
              {NOT_FROM_CLASS_BADGE}
            </span>
          )}
          <p>{reply.answer.text}</p>
          {isSpeaking && (
            <button type="button" onClick={onStopSpeaking} className="text-sm font-medium text-accent-deep underline">
              Speaking · tap to stop
            </button>
          )}
          {reply.answer.kind === "from_class" && (
            <ul aria-label="From your class" className="space-y-2">
              {reply.answer.references.map((reference) => {
                const key = `${entryId}:${reference.segmentId}`;
                return (
                  <li key={key}>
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
