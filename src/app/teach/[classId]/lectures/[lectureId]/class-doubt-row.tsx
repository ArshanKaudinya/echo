"use client";

import { useId, useState } from "react";
import { formatClock } from "@/app/_shared/format";
import type { TeacherClassDoubt } from "@/contracts/teacher";
import { Button } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
import { Pill } from "@/components/ui/pill";
import { SectionLabel } from "@/components/ui/section-label";
import { useMessages } from "@/i18n/i18n-provider";
import { DoubtLineLink } from "../../doubt-line-link";
import { ListenButton } from "./listen-button";
import { TeacherReplyComposer } from "./teacher-reply-composer";

type ClassDoubtRowProps = {
  doubt: TeacherClassDoubt;
  isNew: boolean;
  /** Plays the doubt's line; null when it has no line or the line has no audio */
  listen: { playing: boolean; toggle: () => void } | null;
  onDiscussedChange: (discussed: boolean) => void;
  onHide: () => void;
};

/** One class doubt: the moment it is about, and the teacher's two ways to answer it, in Echo and in class. */
export function ClassDoubtRow({ doubt, isNew, listen, onDiscussedChange, onHide }: ClassDoubtRowProps) {
  const copy = useMessages().teacherOverview;
  const textId = useId();
  const [replying, setReplying] = useState(false);

  return (
    <li className="flex flex-col gap-2.5 border-t border-row-line py-4 first:border-t-0 first:pt-0">
      <div className="flex flex-col gap-1">
        <p
          id={textId}
          className={cx(
            "text-15 leading-5.25 font-semibold",
            doubt.cleared ? "text-ink-faint line-through" : "text-ink",
          )}
        >
          {doubt.text}
        </p>
        <p className="flex flex-wrap items-center gap-2 text-13 text-ink-soft">
          <span>{`${copy.votes(doubt.voteCount)}${isNew && !doubt.cleared ? copy.newSuffix : ""}`}</span>
          {doubt.teacherReply && <Pill variant="neutral">{copy.repliedInEcho}</Pill>}
        </p>
      </div>
      {doubt.line && (
        <div className="flex min-w-0 items-center gap-2">
          <DoubtLineLink
            line={doubt.line}
            href={`?view=transcript&line=${doubt.line.id}`}
            className="min-w-0 flex-1"
          />
          {listen && (
            <ListenButton
              playing={listen.playing}
              onClick={listen.toggle}
              label={copy.listenFrom(formatClock(doubt.line.startMs))}
            />
          )}
        </div>
      )}
      {doubt.teacherReply && !replying && (
        <div className="flex flex-col gap-1 rounded-row bg-hover-fill px-3 py-2.5">
          <SectionLabel>{copy.yourReply}</SectionLabel>
          <p className="text-15 leading-5.75 whitespace-pre-line">{doubt.teacherReply.text}</p>
        </div>
      )}
      {replying ? (
        <TeacherReplyComposer doubtId={doubt.id} reply={doubt.teacherReply} onClose={() => setReplying(false)} />
      ) : (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Button variant="outline" size={36} aria-describedby={textId} onClick={() => setReplying(true)}>
            {doubt.teacherReply ? copy.editReply : copy.reply}
          </Button>
          <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-14 font-semibold">
            <span className="relative grid size-6 shrink-0 place-items-center">
              <input
                type="checkbox"
                checked={doubt.cleared}
                aria-describedby={textId}
                onChange={(event) => onDiscussedChange(event.target.checked)}
                className="peer size-6 cursor-pointer appearance-none rounded-tiny border-strong border-ink bg-surface checked:bg-ink"
              />
              <span aria-hidden="true" className="pointer-events-none absolute hidden text-14 text-canvas peer-checked:block">
                ✓
              </span>
            </span>
            {copy.discussedInClass}
          </label>
          <Button variant="danger" size={36} aria-describedby={textId} className="ml-auto" onClick={onHide}>
            {copy.hideFromClass}
          </Button>
        </div>
      )}
    </li>
  );
}
