import { useEffect, useRef, useState, type FormEvent } from "react";
import { formatClock } from "@/app/_shared/format";
import type { LineRef } from "@/contracts/lines";
import { cx } from "@/components/ui/cx";
import { TextField, type TextFieldRadius } from "@/components/ui/text-field";
import { useMessages } from "@/i18n/i18n-provider";
import { MicButton } from "./mic-button";
import { useVoiceQuestion, type VoiceTranscript } from "./use-voice-question";

export type AskFormShape = "bar" | "panel";

const fieldRadius: Record<AskFormShape, TextFieldRadius> = { bar: "menu", panel: "control" };

const submitRadiusClass: Record<AskFormShape, string> = { bar: "rounded-menu", panel: "rounded-control" };

/** Typing during a recording is kept: the transcript follows whatever the student typed. */
function withTranscript(typed: string, transcript: string): string {
  return typed.trim() ? `${typed.trimEnd()} ${transcript}` : transcript;
}

/**
 * Typing or speaking a doubt. While the mic records, Stop stays visible whatever the field holds.
 * The input takes focus whenever the context line is chosen or removed, so focus never falls to the page.
 */
export function AskForm({
  classId,
  contextLine,
  shape,
  answerPending,
  onAsk,
  onListeningStart,
}: {
  classId: string;
  contextLine: LineRef | null;
  shape: AskFormShape;
  /** A question is being answered, so another can be written but not sent. */
  answerPending: boolean;
  onAsk: (text: string, heardText: string) => void;
  onListeningStart: () => void;
}) {
  const t = useMessages().ask;
  const [text, setText] = useState("");
  const [heardText, setHeardText] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const voice = useVoiceQuestion({
    classId,
    onListeningStart,
    onTranscribed: (transcript: VoiceTranscript) => {
      setText((typed) => withTranscript(typed, transcript.correctedText));
      setHeardText(transcript.heardText);
    },
  });

  const contextLineId = contextLine?.id ?? null;
  const focusedContextLineId = useRef(contextLineId);
  useEffect(() => {
    if (contextLineId === focusedContextLineId.current) return;
    focusedContextLineId.current = contextLineId;
    inputRef.current?.focus();
  }, [contextLineId]);

  const question = text.trim();
  const canSend = question !== "" && !answerPending && !voice.listening && !voice.transcribing;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSend) return;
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
        radius={fieldRadius[shape]}
        className="flex-1"
        value={text}
        onChange={(event) => edit(event.target.value)}
        placeholder={placeholder}
        readOnly={voice.transcribing}
        autoComplete="off"
        enterKeyHint="send"
      />
      {question && !voice.listening ? (
        <button
          type="submit"
          disabled={!canSend}
          className={cx(
            "inline-flex h-12 shrink-0 items-center justify-center bg-ink px-4.5 text-15 font-semibold whitespace-nowrap text-canvas hover:not-disabled:bg-ink-hover disabled:opacity-50",
            submitRadiusClass[shape],
          )}
        >
          {t.ask}
        </button>
      ) : (
        <MicButton listening={voice.listening} disabled={voice.transcribing} shape={shape} onToggle={voice.toggle} />
      )}
    </form>
  );
}
