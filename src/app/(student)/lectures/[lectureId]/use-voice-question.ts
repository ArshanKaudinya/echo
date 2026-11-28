import { useState } from "react";
import { useHoldToTalk, type MicNotice } from "@/app/_shared/use-hold-to-talk";
import { callApi } from "@/app/call-api";
import { TranscribeQuestionResponse } from "@/contracts/questions";
import { useToast } from "@/components/ui/toast";
import { useMessages } from "@/i18n/i18n-provider";

export type VoiceTranscript = { heardText: string; correctedText: string };

/** Tap to start, tap to stop; the recording is transcribed and handed back as text the student can still edit. */
export function useVoiceQuestion({
  classId,
  onTranscribed,
}: {
  classId: string;
  onTranscribed: (transcript: VoiceTranscript) => void;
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
      showToast(result.failure.code === "key_not_set" ? t.speechKeyNotSet : result.failure.message);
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
    showToast(t.listening);
    void mic.press();
  }

  return { listening, transcribing, toggle };
}
