import { useRef, useState } from "react";
import type { StudentPractice } from "@/contracts/student";
import { useMessages } from "@/i18n/i18n-provider";
import { usePracticeAttempt } from "./use-practice-attempt";
import { appendTranscript, useVoiceQuestion } from "./use-voice-question";

/**
 * Everything the practice card holds — the draft, the mic and the reply — owned by the lecture screen, so the draft and a
 * recording survive the card moving between the transcript and the doubts panel.
 * A transcript that arrives after its draft was sent, or after the answer showed, is dropped. Null without a practice question.
 */
export function usePracticeState({
  lectureId,
  classId,
  practice: practiceProp,
  onListeningStart,
}: {
  lectureId: string;
  classId: string;
  practice: StudentPractice | null;
  onListeningStart: () => void;
}) {
  const t = useMessages().practice;
  const { practice, pendingRequest, submitResponse, rate } = usePracticeAttempt({ lectureId, practice: practiceProp });
  const [draft, setDraft] = useState("");
  const [retrying, setRetrying] = useState(false);
  /** Bumped whenever the draft is sent or put away; a transcript is kept only if its recording began in the same draft. */
  const draftGeneration = useRef(0);
  const recordingGeneration = useRef(0);
  const revealJustShown = useRef(false);
  const voice = useVoiceQuestion({
    classId,
    listeningToast: t.listeningForAnswer,
    onListeningStart: () => {
      recordingGeneration.current = draftGeneration.current;
      onListeningStart();
    },
    onTranscribed: (transcript) => {
      if (recordingGeneration.current !== draftGeneration.current) return;
      setDraft((typed) => appendTranscript(typed, transcript.correctedText));
    },
  });

  const trying = practice?.myAttempt === null || retrying;
  const response = draft.trim();
  const canSubmit = response !== "" && !voice.listening && !voice.transcribing && pendingRequest === null;

  function putDraftAway() {
    draftGeneration.current += 1;
    voice.stop();
  }

  function submit() {
    if (!canSubmit) return;
    putDraftAway();
    submitResponse(response, () => {
      putDraftAway();
      revealJustShown.current = true;
      setRetrying(false);
      setDraft("");
    });
  }

  /** True once, right after a sent try reveals the teacher's answer, so focus can move to it. */
  function takeRevealJustShown(): boolean {
    const shown = revealJustShown.current;
    revealJustShown.current = false;
    return shown;
  }

  if (!practice) return null;
  return {
    practice,
    draft,
    setDraft,
    trying,
    retrying,
    canSubmit,
    pendingRequest,
    voice,
    submit,
    rate,
    tryAgain: () => setRetrying(true),
    cancelTryAgain: () => {
      putDraftAway();
      setRetrying(false);
    },
    takeRevealJustShown,
  };
}

export type PracticeState = NonNullable<ReturnType<typeof usePracticeState>>;
