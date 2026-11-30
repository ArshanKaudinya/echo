import { useState } from "react";
import { useHoldToTalk, type MicNotice } from "@/app/_shared/use-hold-to-talk";
import { callApi, isOffline, type ApiFailure } from "@/app/call-api";
import { TranscribeQuestionResponse } from "@/contracts/questions";
import { useToast } from "@/components/ui/toast";
import { useMessages } from "@/i18n/i18n-provider";
import type { Messages } from "@/i18n/messages";

export type VoiceTranscript = { heardText: string; correctedText: string };

/** Typing during a recording is kept: the transcript follows whatever the student typed. */
export function appendTranscript(typed: string, transcript: string): string {
  return typed.trim() ? `${typed.trimEnd()} ${transcript}` : transcript;
}

/** Tap to start, tap to stop; the recording is transcribed and handed back as text the student can still edit. */
export function useVoiceQuestion({
  classId,
  onTranscribed,
  onListeningStart,
  listeningToast,
}: {
  classId: string;
  onTranscribed: (transcript: VoiceTranscript) => void;
  onListeningStart?: () => void;
  /** Shown while listening when the recording isn't a doubt */
  listeningToast?: string;
}) {
  const t = useMessages().ask;
  const showToast = useToast();
  const [transcribing, setTranscribing] = useState(false);

  const noticeToast: Record<MicNotice, string | null> = {
    ready: null,
    unsupported: t.voiceUnsupported,
    permission_denied: t.micBlocked,
    too_short: t.heardNothing,
  };

  const mic = useHoldToTalk({
    onRecorded: (audio) => void transcribe(audio),
    onNoSpeech: () => showToast(t.heardNothing),
    onNotice: (notice) => {
      const message = noticeToast[notice];
      if (message) showToast(message);
    },
  });

  async function transcribe(audio: Blob) {
    setTranscribing(true);
    const form = new FormData();
    form.append("audio", audio, "question");
    const result = await callApi(
      `/api/classes/${classId}/questions/transcribe`,
      { method: "POST", body: form },
      TranscribeQuestionResponse,
    );
    setTranscribing(false);

    if (!result.ok) {
      showToast(transcribeFailureMessage(result.failure, t));
      return;
    }
    const correctedText = result.data.correctedText.trim();
    if (!correctedText) {
      showToast(t.heardNothing);
      return;
    }
    onTranscribed({ heardText: result.data.heardText, correctedText });
  }

  const listening = mic.phase !== "idle";

  function toggle() {
    if (listening) {
      mic.release();
      return;
    }
    onListeningStart?.();
    showToast(listeningToast ?? t.listening);
    void mic.press();
  }

  return {
    listening,
    transcribing,
    toggle,
    /** Ends a recording in progress, if any; what it caught is still transcribed and handed back. */
    stop: mic.release,
  };
}

function transcribeFailureMessage(failure: ApiFailure, t: Messages["ask"]): string {
  if (isOffline(failure)) return t.offline;
  if (failure.code === "key_not_set") return t.speechKeyNotSet;
  if (failure.code === "rate_limited") return t.rateLimited;
  return failure.message;
}
