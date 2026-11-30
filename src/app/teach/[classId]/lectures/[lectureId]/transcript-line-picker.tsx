"use client";

import { useState, type MouseEvent, type ReactNode } from "react";
import type { AudioChunk } from "@/contracts/lines";
import { MakeKeyMomentSheet, type PickedLine } from "./make-key-moment-sheet";

type TranscriptLinePickerProps = {
  lectureId: string;
  audio: AudioChunk[];
  titledMomentCount: number;
  /** Server-rendered lines; each pickable line is a button carrying `data-start-ms`, `data-end-ms` and a `[data-line-text]` */
  children: ReactNode;
};

/** One delegated listener for the whole transcript: tapping a line offers to make it a key moment. */
export function TranscriptLinePicker({ lectureId, audio, titledMomentCount, children }: TranscriptLinePickerProps) {
  const [picked, setPicked] = useState<PickedLine | null>(null);

  function pickLine(event: MouseEvent<HTMLDivElement>) {
    const button = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-start-ms]") : null;
    if (!button) return;
    setPicked({
      startMs: Number(button.dataset.startMs),
      endMs: Number(button.dataset.endMs),
      text: button.querySelector("[data-line-text]")?.textContent ?? "",
    });
  }

  return (
    <div onClick={pickLine}>
      {children}
      <MakeKeyMomentSheet
        lectureId={lectureId}
        audio={audio}
        titledMomentCount={titledMomentCount}
        line={picked}
        onClose={() => setPicked(null)}
      />
    </div>
  );
}
