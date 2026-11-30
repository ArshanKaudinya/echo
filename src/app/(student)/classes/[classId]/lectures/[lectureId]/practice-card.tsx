import { useId, type FormEvent } from "react";
import { PRACTICE_SELF_ASSESSMENTS } from "@/contracts/enums";
import { PracticeResponseText, type PracticeSelfAssessment } from "@/contracts/student";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SectionLabel } from "@/components/ui/section-label";
import { useMessages } from "@/i18n/i18n-provider";
import { MicButton } from "./mic-button";
import type { PracticeState } from "./use-practice-state";

const choiceLabel: Record<PracticeSelfAssessment, "gotIt" | "partly" | "notYet"> = {
  got_it: "gotIt",
  partly: "partly",
  not_yet: "notYet",
};

const choiceNote: Record<PracticeSelfAssessment, "gotItNote" | "partlyNote" | "notYetNote"> = {
  got_it: "gotItNote",
  partly: "partlyNote",
  not_yet: "notYetNote",
};

type PracticeCardProps = {
  /** Lets the lecture screen scroll to the card and focus it. */
  id: string;
  state: PracticeState;
  onAsk: (text: string) => void;
};

/** "Try a new example": the student answers first, then sees the teacher's answer and says how theirs compared. */
export function PracticeCard({ id, state, onAsk }: PracticeCardProps) {
  const { practice: t, ask: askCopy } = useMessages();
  const headingId = useId();
  const compareId = useId();
  const { practice, voice, pendingRequest } = state;
  const attempt = practice.myAttempt;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    state.submit();
  }

  function focusIfJustRevealed(element: HTMLElement | null) {
    if (element && state.takeRevealJustShown()) element.focus();
  }

  return (
    <Card id={id} tabIndex={-1} role="region" aria-labelledby={headingId} className="flex flex-col gap-3 -outline-offset-2">
      <SectionLabel level={2} id={headingId}>
        {t.heading}
      </SectionLabel>
      <p className="text-17 leading-6 font-semibold">{practice.question}</p>
      {state.trying || attempt === null ? (
        <form onSubmit={submit} className="flex flex-col gap-2.5">
          <div className="flex items-start gap-2">
            <label className="flex min-w-0 flex-1">
              <span className="sr-only">{t.answerLabel}</span>
              <textarea
                value={state.draft}
                onChange={(event) => state.setDraft(event.target.value)}
                placeholder={voice.transcribing ? askCopy.transcribingPlaceholder : t.answerPlaceholder}
                readOnly={voice.transcribing}
                autoFocus={state.retrying}
                rows={3}
                maxLength={PracticeResponseText.maxLength ?? undefined}
                className="min-h-24 w-full min-w-0 resize-y rounded-control border border-control-edge bg-canvas px-3.5 py-3 text-16 leading-6 placeholder:text-ink-faint focus:border-ink focus:bg-surface focus:outline-hidden"
              />
            </label>
            <MicButton
              listening={voice.listening}
              disabled={voice.transcribing}
              shape="panel"
              speakLabel={t.speakAnswer}
              onToggle={voice.toggle}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size={44} disabled={!state.canSubmit} pending={pendingRequest === "response"}>
              {t.compareWithTeacher}
            </Button>
            {state.retrying && (
              <Button variant="quiet" size={44} onClick={state.cancelTryAgain}>
                {t.cancelTryAgain}
              </Button>
            )}
          </div>
        </form>
      ) : (
        <>
          <div ref={focusIfJustRevealed} tabIndex={-1} className="flex flex-col gap-2 -outline-offset-2">
            <div className="flex flex-col gap-1 rounded-control border border-line bg-canvas px-3.5 py-3">
              <SectionLabel>{t.youWrote}</SectionLabel>
              <p className="text-15 leading-5.75 whitespace-pre-line">{attempt.response}</p>
            </div>
            <div className="flex flex-col gap-1 rounded-control border border-paper-edge bg-paper px-3.5 py-3">
              <SectionLabel>{t.teacherAnswer}</SectionLabel>
              <p className="text-15 leading-5.75 whitespace-pre-line text-transcript-ink">{practice.answer}</p>
            </div>
          </div>
          <div role="group" aria-labelledby={compareId} className="flex flex-col gap-2">
            <p id={compareId} className="text-15 font-semibold">
              {t.compareQuestion}
            </p>
            <div className="grid grid-cols-3 gap-2">
              {PRACTICE_SELF_ASSESSMENTS.map((choice) => (
                <Button
                  key={choice}
                  variant={attempt.selfAssessment === choice ? "primary" : "outline"}
                  size={44}
                  aria-pressed={attempt.selfAssessment === choice}
                  pending={pendingRequest === choice}
                  disabled={pendingRequest !== null}
                  onClick={() => state.rate(choice)}
                >
                  {t[choiceLabel[choice]]}
                </Button>
              ))}
            </div>
          </div>
          <div aria-live="polite" className="empty:hidden">
            {attempt.selfAssessment && (
              <p className="text-14 leading-5.5 text-ink-soft">{t[choiceNote[attempt.selfAssessment]]}</p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {attempt.selfAssessment === "not_yet" && (
              <Button variant="outline" size={44} onClick={() => onAsk(practice.question)}>
                {t.askAboutThis}
              </Button>
            )}
            <Button variant="quiet" size={44} disabled={pendingRequest !== null} onClick={state.tryAgain}>
              {t.tryAgain}
            </Button>
          </div>
        </>
      )}
    </Card>
  );
}
