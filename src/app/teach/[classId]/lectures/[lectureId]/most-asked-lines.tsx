import Link from "next/link";
import { useId } from "react";
import type { TeacherLine } from "@/contracts/teacher";
import { formatClock } from "@/app/_shared/format";
import { cx } from "@/components/ui/cx";
import { getMessages } from "@/i18n/messages";

/** The lines students asked about most, ranked, each opening its place in the transcript. */
export function MostAskedLines({ lines }: { lines: TeacherLine[] }) {
  const copy = getMessages("en").teacherOverview;
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className="flex flex-col">
      <h3 id={headingId} className="pb-2.5 text-15 font-semibold">
        {copy.mostAskedHeading}
      </h3>
      <ol>
        {lines.map((line, rank) => (
          <li key={line.id}>
            <Link
              href={`?view=transcript&line=${line.id}`}
              scroll={false}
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
    </section>
  );
}
