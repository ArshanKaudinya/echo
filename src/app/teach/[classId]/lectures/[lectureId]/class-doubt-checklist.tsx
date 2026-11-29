"use client";

import { useId, useState } from "react";
import type { TeacherClassDoubt } from "@/contracts/teacher";
import { cx } from "@/components/ui/cx";
import { useMessages } from "@/i18n/i18n-provider";
import { DoubtLineLink } from "../../doubt-line-link";
import { isNewDoubt } from "./class-doubt-order";
import { useClearedToggle } from "./use-cleared-toggle";

export function ClassDoubtChecklist({ doubts }: { doubts: TeacherClassDoubt[] }) {
  const copy = useMessages().teacherOverview;
  const headingId = useId();
  const [shownAtMs] = useState(Date.now);
  const { doubts: orderedDoubts, setCleared } = useClearedToggle(doubts);

  return (
    <section aria-labelledby={headingId} className="flex flex-col">
      <h2 id={headingId} className="pb-2.5 text-17 font-semibold">
        {copy.checklistHeading}
      </h2>
      {orderedDoubts.length === 0 ? (
        <p className="border-t border-row-line py-3 text-15 text-ink-soft">{copy.checklistEmpty}</p>
      ) : (
        <ul>
          {orderedDoubts.map((doubt) => (
            <li key={doubt.id} className="flex flex-col gap-1 border-t border-row-line py-3">
              <label
                className={cx("flex cursor-pointer items-center gap-3", doubt.cleared ? "text-ink-faint" : "text-ink")}
              >
                <span className="relative grid size-6 shrink-0 place-items-center">
                  <input
                    type="checkbox"
                    checked={doubt.cleared}
                    onChange={(event) => setCleared(doubt.id, event.target.checked)}
                    className="peer size-6 cursor-pointer appearance-none rounded-tiny border-strong border-ink bg-surface checked:bg-ink"
                  />
                  <span aria-hidden="true" className="pointer-events-none absolute hidden text-14 text-canvas peer-checked:block">
                    ✓
                  </span>
                </span>
                <span className="flex flex-1 flex-col gap-0.5">
                  <span className={cx("text-15 leading-5.25 font-semibold", doubt.cleared && "line-through")}>
                    {doubt.text}
                  </span>
                  <span className="text-13 text-ink-soft">
                    {doubt.cleared
                      ? copy.takenUpInClass
                      : `${copy.votes(doubt.voteCount)}${isNewDoubt(doubt, shownAtMs) ? copy.newSuffix : ""}`}
                  </span>
                </span>
              </label>
              {doubt.line && (
                <DoubtLineLink line={doubt.line} href={`?view=transcript&line=${doubt.line.id}`} className="ml-9" />
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
