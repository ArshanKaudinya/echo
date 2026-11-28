"use client";

import { useRef, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { MicIcon } from "@/components/mic-icon";
import { SILENT_HOLD_LINE } from "./ask-copy";
import { LEVEL_HISTORY_LENGTH, useHoldToTalk, type HoldToTalkCallbacks, type MicPhase } from "@/app/_shared/use-hold-to-talk";

const HOLDABLE: CSSProperties = {
  touchAction: "none",
  userSelect: "none",
  WebkitUserSelect: "none",
  WebkitTouchCallout: "none",
};

const PHASE_LABELS: Record<MicPhase, string> = {
  idle: "Hold to talk",
  awaiting_permission: "Allow the mic",
  recording: "Listening…",
};

export function MicButton({ onPress, ...callbacks }: { onPress: () => void } & HoldToTalkCallbacks) {
  const { phase, levels, silentTooLong, press, release } = useHoldToTalk(callbacks);
  const holdingPointer = useRef<number | null>(null);

  const start = () => {
    onPress();
    void press();
  };

  const handlePointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.preventDefault();
    if (holdingPointer.current !== null) return;
    holdingPointer.current = event.pointerId;
    event.currentTarget.setPointerCapture(event.pointerId);
    start();
  };

  const handlePointerEnd = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.pointerId !== holdingPointer.current) return;
    holdingPointer.current = null;
    release();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== " " && event.key !== "Enter") return;
    event.preventDefault();
    if (!event.repeat) start();
  };

  const handleKeyUp = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== " " && event.key !== "Enter") return;
    event.preventDefault();
    release();
  };

  const isRecording = phase === "recording";

  return (
    <div className="flex flex-col items-center gap-2">
      <Waveform levels={levels} visible={isRecording} />
      <button
        type="button"
        aria-pressed={isRecording}
        style={HOLDABLE}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onLostPointerCapture={handlePointerEnd}
        onKeyDown={handleKeyDown}
        onKeyUp={handleKeyUp}
        onBlur={() => {
          holdingPointer.current = null;
          release();
        }}
        onContextMenu={(event) => event.preventDefault()}
        className={`flex size-28 flex-col items-center justify-center gap-1 rounded-full text-paper shadow-lg ring-8 transition-transform ${
          isRecording ? "scale-105 bg-accent-deep ring-accent/30" : "bg-accent ring-accent-soft hover:bg-accent-deep"
        }`}
      >
        <MicIcon className="size-11" />
        <span className="font-semibold">{PHASE_LABELS[phase]}</span>
      </button>
      {isRecording && silentTooLong && (
        <p role="status" className="text-center text-sm text-ink-soft">
          {SILENT_HOLD_LINE}
        </p>
      )}
    </div>
  );
}

function Waveform({ levels, visible }: { levels: number[]; visible: boolean }) {
  const bars = Array.from({ length: LEVEL_HISTORY_LENGTH }, (_, index) => levels[index - LEVEL_HISTORY_LENGTH + levels.length] ?? 0);
  return (
    <div aria-hidden="true" className={`flex h-6 items-center gap-0.5 ${visible ? "opacity-100" : "opacity-0"}`}>
      {bars.map((level, index) => (
        <span
          key={index}
          className="w-1 rounded-full bg-accent"
          style={{ height: `${Math.max(8, Math.round(level * 100))}%` }}
        />
      ))}
    </div>
  );
}
