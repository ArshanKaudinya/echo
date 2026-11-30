"use client";

import { useState } from "react";
import type { AudioChunk } from "@/contracts/lines";
import type { TeacherClassDoubt } from "@/contracts/teacher";
import { useMessages } from "@/i18n/i18n-provider";
import { ClassDoubtRow } from "./class-doubt-row";
import { isNewDoubt } from "./class-doubt-order";
import { HideDoubtSheet } from "./hide-doubt-sheet";
import { useClearedToggle } from "./use-cleared-toggle";
import { useClipPlayer } from "./use-clip-player";

type ClassDoubtChecklistProps = {
  doubts: TeacherClassDoubt[];
  audio: AudioChunk[];
  /** Where each doubt's line ends, by line id, so Listen plays exactly that line */
  lineEndsMs: Record<string, number>;
};

/** The lecture's class doubts, the ones that need a reply first; each can be replied to, ticked off or hidden. */
export function ClassDoubtChecklist({ doubts, audio, lineEndsMs }: ClassDoubtChecklistProps) {
  const copy = useMessages().teacherOverview;
  const [shownAtMs] = useState(Date.now);
  const [hiding, setHiding] = useState<TeacherClassDoubt | null>(null);
  const { doubts: orderedDoubts, setCleared } = useClearedToggle(doubts);
  const player = useClipPlayer(audio);

  if (orderedDoubts.length === 0) {
    return <p className="max-w-160 text-15 leading-normal text-ink-soft">{copy.checklistEmpty}</p>;
  }

  return (
    <>
      <ul className="max-w-160">
        {orderedDoubts.map((doubt) => {
          const line = doubt.line;
          const clip = line && { startMs: line.startMs, endMs: lineEndsMs[line.id] ?? line.startMs };
          return (
            <ClassDoubtRow
              key={doubt.id}
              doubt={doubt}
              isNew={isNewDoubt(doubt, shownAtMs)}
              listen={
                clip && clip.endMs > clip.startMs && player.canPlay(clip)
                  ? { playing: player.playingKey === doubt.id, toggle: () => player.toggle(doubt.id, clip) }
                  : null
              }
              onDiscussedChange={(discussed) => setCleared(doubt.id, discussed)}
              onHide={() => setHiding(doubt)}
            />
          );
        })}
      </ul>
      <HideDoubtSheet doubt={hiding} onClose={() => setHiding(null)} />
    </>
  );
}
