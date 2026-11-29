import { useId, useRef, useState, type FormEvent } from "react";
import { PRACTICE_SELF_ASSESSMENTS } from "@/contracts/enums";
import type { PracticeSelfAssessment, StudentPractice } from "@/contracts/student";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SectionLabel } from "@/components/ui/section-label";
import { TextField } from "@/components/ui/text-field";
import { useMessages } from "@/i18n/i18n-provider";
import { MicButton } from "./mic-button";
import { usePracticeAttempt } from "./use-practice-attempt";
import { useVoiceQuestion } from "./use-voice-question";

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
  lectureId: string;
  classId: string;
  practice: StudentPractice;
  onAsk: (text: string) => void;
};

/** "Try a new example": the student answers first, then sees the teacher's answer and says how theirs compared. */
export function PracticeCard({ lectureId, classId, practice: practiceProp, onAsk }: PracticeCardProps) {
  const { practice: t, ask: askCopy } = useMessages();
  const headingId = useId();
  const compareId = useId();
  const { practice, pendingRequest, submitResponse, rate } = usePracticeAttempt({ lectureId, practice: practiceProp });
  const [retrying, setRetrying] = useState(false);
  const [draft, setDraft] = useState("");
  const focusRevealOnMount = useRef(false);
  const voice = useVoiceQuestion({
    classId,
    onTranscribed: (transcript) => setDraft(transcript.correctedText),
    listeningToast: t.listeningForAnswer,
  });

  const attempt = practice.myAttempt;
  const trying = attempt === null || retrying;
  const response = draft.trim();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!response) return;
    submitResponse(response, () => {
      focusRevealOnMount.current = true;
      setRetrying(false);
      setDraft("");
    });
  }

  function focusIfJustRevealed(element: HTMLElement | null) {
    if (!element || !focusRevealOnMount.current) return;
    focusRevealOnMount.current = false;
    element.focus();
  }

  return (
    <Card role="region" aria-labelledby={headingId} className="flex flex-col gap-3">
      <SectionLabel level={2} id={headingId}>
        {t.heading}
      </SectionLabel>
      <p className="text-17 leading-6 font-semibold">{practice.question}</p>
      {trying ? (
        <form onSubmit={submit} className="flex flex-col gap-2.5">
          <div className="flex gap-2">
            <TextField
              label={t.answerLabel}
              hideLabel
              variant="canvas"
              className="flex-1"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder={voice.transcribing ? askCopy.transcribingPlaceholder : t.answerPlaceholder}
              readOnly={voice.transcribing}
              autoFocus={retrying}
              autoComplete="off"
              maxLength={2000}
            />
            <MicButton
              listening={voice.listening}
              disabled={voice.transcribing}
              shape="panel"
              speakLabel={t.speakAnswer}
              onToggle={voice.toggle}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size={44} disabled={!response} pending={pendingRequest === "response"}>
              {t.checkAnswer}
            </Button>
            {retrying && (
              <Button variant="quiet" size={44} onClick={() => setRetrying(false)}>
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
                  onClick={() => rate(choice)}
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
            <Button variant="quiet" size={44} disabled={pendingRequest !== null} onClick={() => setRetrying(true)}>
              {t.tryAgain}
            </Button>
          </div>
        </>
      )}
    </Card>
  );
}
