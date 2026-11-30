"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { z } from "zod";
import { callApi, jsonRequest } from "@/app/call-api";
import { formatClock } from "@/app/_shared/format";
import { MAX_KEY_MOMENTS } from "@/contracts/enums";
import type { AudioChunk } from "@/contracts/lines";
import {
  type KeyMoment,
  KeyMomentResponse,
  keyMomentClip,
} from "@/contracts/moments";
import { Button } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
import { useToast } from "@/components/ui/toast";
import { useMessages } from "@/i18n/i18n-provider";
import { KeyMomentTitleForm } from "./key-moment-title-form";
import { ListenButton } from "./listen-button";
import { useClipPlayer } from "./use-clip-player";

type KeyMomentListProps = {
  lectureId: string;
  /** Every marked moment, titled or not, in lecture order */
  moments: KeyMoment[];
  audio: AudioChunk[];
};

/** The moments students start from: title the ones marked while recording, rename, listen or delete. */
export function KeyMomentList({
  lectureId,
  moments,
  audio,
}: KeyMomentListProps) {
  const copy = useMessages().teacherOverview;
  const router = useRouter();
  const showToast = useToast();
  const player = useClipPlayer(audio);
  const rowIdPrefix = useId();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const titledCount = moments.filter((moment) => moment.title !== null).length;

  function remove(momentId: string) {
    setError(null);
    setDeletingId(momentId);
    startTransition(async () => {
      const result = await callApi(
        `/api/lectures/${lectureId}/moments/${momentId}`,
        { method: "DELETE" },
        z.null(),
      );
      setDeletingId(null);
      if (!result.ok) {
        setError(result.failure.message);
        return;
      }
      showToast(copy.keyMomentDeleted);
      startTransition(() => router.refresh());
    });
  }

  return (
    <div className="flex max-w-160 flex-col gap-3">
      {moments.length === 0 ? (
        <p className="text-15 leading-normal text-ink-soft">
          {copy.keyMomentsEmpty(MAX_KEY_MOMENTS)}
        </p>
      ) : (
        <>
          <p className="text-14 leading-normal text-ink-soft">
            {titledCount >= MAX_KEY_MOMENTS
              ? copy.keyMomentsFull(MAX_KEY_MOMENTS)
              : copy.keyMomentsIntro(MAX_KEY_MOMENTS)}
          </p>
          {error && (
            <p role="alert" className="text-14 leading-normal text-danger">
              {error}
            </p>
          )}
          <ol>
            {moments.map((moment) => {
              const clock = formatClock(moment.atMs);
              const clip = keyMomentClip(moment, moments);
              const canTitle =
                moment.title !== null || titledCount < MAX_KEY_MOMENTS;
              const labelId = `${rowIdPrefix}-${moment.id}`;
              return (
                <li
                  key={moment.id}
                  className="flex flex-col gap-2.5 border-t border-row-line py-3.5"
                >
                  <div className="grid grid-cols-[52px_minmax(0,1fr)] items-baseline gap-3">
                    <span className="font-mono text-12 font-semibold">
                      {clock}
                    </span>
                    <span
                      id={labelId}
                      className={cx(
                        "text-15 leading-5.5",
                        moment.title ? "font-semibold" : "text-ink-soft",
                      )}
                    >
                      {moment.title ?? copy.markedWhileRecording(clock)}
                    </span>
                  </div>
                  {editingId === moment.id ? (
                    <KeyMomentTitleForm
                      defaultTitle={moment.title}
                      save={(title) =>
                        callApi(
                          `/api/lectures/${lectureId}/moments/${moment.id}`,
                          jsonRequest("PATCH", { title }),
                          KeyMomentResponse,
                        )
                      }
                      onSaved={() => {
                        setEditingId(null);
                        showToast(copy.keyMomentSaved);
                        router.refresh();
                      }}
                      onCancel={() => setEditingId(null)}
                    />
                  ) : (
                    <div className="flex flex-wrap items-center gap-2 pl-16">
                      {player.canPlay(clip) && (
                        <ListenButton
                          playing={player.playingKey === moment.id}
                          onClick={() => player.toggle(moment.id, clip)}
                          label={copy.listenFrom(clock)}
                        />
                      )}
                      {canTitle && (
                        <Button
                          variant="quiet"
                          size={36}
                          aria-describedby={labelId}
                          onClick={() => setEditingId(moment.id)}
                        >
                          {moment.title ? copy.editTitle : copy.addTitle}
                        </Button>
                      )}
                      <Button
                        variant="danger"
                        size={36}
                        aria-describedby={labelId}
                        pending={deletingId === moment.id}
                        onClick={() => remove(moment.id)}
                      >
                        {copy.deleteMoment}
                      </Button>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        </>
      )}
    </div>
  );
}
