import Link from "next/link";
import { useId } from "react";
import type { TeacherLine } from "@/contracts/teacher";
import { formatClock } from "@/app/_shared/format";
import { cx } from "@/components/ui/cx";
import { getMessages } from "@/i18n/messages";

export function MostAskedMoments({ moments }: { moments: TeacherLine[] }) {
  const copy = getMessages("en").teacherOverview;
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className="flex flex-col">
      <h2 id={headingId} className="pb-2.5 text-17 font-semibold">
        {copy.momentsHeading}
      </h2>
      {moments.length === 0 ? (
        <p className="border-t border-row-line py-3 text-15 text-ink-soft">{copy.noDoubtsYet}</p>
      ) : (
        <ol>
          {moments.map((line, rank) => (
            <li key={line.id}>
              <Link
                href={`?view=transcript&line=${line.id}`}
                className="grid grid-cols-[52px_minmax(0,1fr)_auto] items-baseline gap-3 border-t border-row-line py-3 no-underline"
              >
                <span className="font-mono text-12 font-semibold">{formatClock(line.startMs)}</span>
                <span className="flex flex-col gap-0.5">
                  <span className="text-15 leading-5.5">
                    <span className={cx("box-decoration-clone px-0.75 py-px", rank === 0 && "bg-highlight")}>
                      {line.text}
                    </span>
                  </span>
                  <span className="text-13 text-ink-soft">{copy.timesAsked(line.askCount)}</span>
                </span>
                <span aria-hidden="true" className="text-15 font-semibold">
                  {line.askCount}
                </span>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
