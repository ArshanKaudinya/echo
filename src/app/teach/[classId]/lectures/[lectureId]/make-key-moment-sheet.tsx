"use client";

import { useRouter } from "next/navigation";
import { useId } from "react";
import { callApi, jsonPost } from "@/app/call-api";
import { formatClock } from "@/app/_shared/format";
import { MAX_KEY_MOMENTS } from "@/contracts/enums";
import type { AudioChunk } from "@/contracts/lines";
import { KeyMomentResponse, type CreateKeyMomentRequest } from "@/contracts/moments";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";
import { useMessages } from "@/i18n/i18n-provider";
import { KeyMomentTitleForm } from "./key-moment-title-form";
import { ListenButton } from "./listen-button";
import { useClipPlayer } from "./use-clip-player";

export type PickedLine = { startMs: number; endMs: number; text: string };

type MakeKeyMomentSheetProps = {
  lectureId: string;
  audio: AudioChunk[];
  titledMomentCount: number;
  /** The line to start the moment at, or null while the sheet is closed */
  line: PickedLine | null;
  onClose: () => void;
};

export function MakeKeyMomentSheet({ lectureId, audio, titledMomentCount, line, onClose }: MakeKeyMomentSheetProps) {
  const { teacherOverview: copy, teacher } = useMessages();
  const router = useRouter();
  const showToast = useToast();
  const titleId = useId();
  const player = useClipPlayer(audio);
  const clip = line && { startMs: line.startMs, endMs: line.endMs };

  function close() {
    player.stop();
    onClose();
  }

  return (
    <Sheet
      open={line !== null}
      onOpenChange={(open) => {
        if (!open) close();
      }}
      labelledBy={titleId}
      maxHeight="80vh"
      closeLabel={teacher.close}
    >
      {line && clip && (
        <div className="flex flex-col gap-4 px-5 pt-2 pb-6">
          <h2 id={titleId} className="font-serif text-20 font-semibold">
            {copy.makeKeyMomentAt(formatClock(line.startMs))}
          </h2>
          <div className="flex items-start gap-3">
            <p className="flex-1 text-15 leading-5.75 text-ink-soft">{line.text}</p>
            {player.canPlay(clip) && (
              <ListenButton
                playing={player.playingKey === "line"}
                onClick={() => player.toggle("line", clip)}
                label={copy.listenFrom(formatClock(line.startMs))}
              />
            )}
          </div>
          {titledMomentCount >= MAX_KEY_MOMENTS ? (
            <>
              <p className="text-15 leading-normal">{copy.keyMomentsFull(MAX_KEY_MOMENTS)}</p>
              <Button variant="outline" size={44} className="self-start" onClick={close}>
                {teacher.close}
              </Button>
            </>
          ) : (
            <KeyMomentTitleForm
              defaultTitle={null}
              save={(title) =>
                callApi(
                  `/api/lectures/${lectureId}/moments`,
                  jsonPost({ atMs: line.startMs, title } satisfies CreateKeyMomentRequest),
                  KeyMomentResponse,
                )
              }
              onSaved={() => {
                close();
                showToast(copy.keyMomentSaved);
                router.refresh();
              }}
              onCancel={close}
            />
          )}
        </div>
      )}
    </Sheet>
  );
}
