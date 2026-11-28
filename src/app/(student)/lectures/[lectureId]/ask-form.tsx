import { useEffect, useRef, useState, type FormEvent } from "react";
import { formatClock } from "@/app/_shared/format";
import type { LineRef } from "@/contracts/lines";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";
import { useMessages } from "@/i18n/i18n-provider";
import { MicButton } from "./mic-button";
import { useVoiceQuestion, type VoiceTranscript } from "./use-voice-question";

export type AskFormShape = "bar" | "panel";

/** Typing or speaking a doubt. The input takes focus whenever a new context line is chosen. */
export function AskForm({
  classId,
  contextLine,
  shape,
  disabled = false,
  onAsk,
}: {
  classId: string;
  contextLine: LineRef | null;
  shape: AskFormShape;
  disabled?: boolean;
  onAsk: (text: string, heardText: string) => void;
}) {
  const t = useMessages().ask;
  const [text, setText] = useState("");
  const [heardText, setHeardText] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const voice = useVoiceQuestion({
    classId,
    onTranscribed: (transcript: VoiceTranscript) => {
      setText(transcript.correctedText);
      setHeardText(transcript.heardText);
    },
  });

  const contextLineId = contextLine?.id ?? null;
  const focusedContextLineId = useRef(contextLineId);
  useEffect(() => {
    if (contextLineId === focusedContextLineId.current) return;
    focusedContextLineId.current = contextLineId;
    if (contextLineId) inputRef.current?.focus();
  }, [contextLineId]);

  const question = text.trim();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!question || disabled) return;
    onAsk(question, heardText);
    setText("");
    setHeardText("");
  }

  function edit(nextText: string) {
    setText(nextText);
    if (!nextText.trim()) setHeardText("");
  }

  const placeholder = voice.transcribing
    ? t.transcribingPlaceholder
    : contextLine
      ? t.askAboutPlaceholder(formatClock(contextLine.startMs))
      : t.askPlaceholder;

  return (
    <form onSubmit={submit} className="flex gap-2">
      <TextField
        ref={inputRef}
        label={t.questionLabel}
        hideLabel
        variant="canvas"
        className="flex-1"
        value={text}
        onChange={(event) => edit(event.target.value)}
        placeholder={placeholder}
        readOnly={voice.transcribing}
        disabled={disabled}
        autoComplete="off"
        enterKeyHint="send"
      />
      {question ? (
        <Button type="submit" size={48} disabled={disabled}>
          {t.ask}
        </Button>
      ) : (
        <MicButton
          listening={voice.listening}
          disabled={disabled || voice.transcribing}
          shape={shape}
          onToggle={voice.toggle}
        />
      )}
    </form>
  );
}
