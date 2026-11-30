import Link from "next/link";
import type { OpenClassDoubt } from "@/contracts/teacher";
import { cx } from "@/components/ui/cx";
import { Pill } from "@/components/ui/pill";
import type { Messages } from "@/i18n/messages";
import { DoubtLineLink } from "./doubt-line-link";

type OpenDoubtsProps = {
  classId: string;
  doubts: OpenClassDoubt[];
  copy: Pick<Messages, "teacher" | "teacherOverview">;
  className?: string;
};

/**
 * What the class needs explained next, across its lectures: every doubt not yet discussed in class, including those
 * already replied to in Echo. Replying and ticking off happen on the lecture's page.
 */
export function OpenDoubts({ classId, doubts, copy, className }: OpenDoubtsProps) {
  const { teacher: t, teacherOverview } = copy;

  return (
    <section aria-labelledby="open-doubts" className={cx("flex flex-col", doubts.length === 0 && "max-sm:hidden", className)}>
      <h2 id="open-doubts" className="text-17 font-semibold">
        {t.openDoubtsHeading}
      </h2>
      {doubts.length === 0 ? (
        <p className="mt-2.5 border-t border-row-line py-3 text-15 leading-normal text-ink-soft">{t.openDoubtsEmpty}</p>
      ) : (
        <>
          <p className="mt-1 mb-2.5 text-14 leading-normal text-ink-soft">{t.openDoubtsHint}</p>
          <ul>
            {doubts.map((doubt) => {
              const lecturePath = `/teach/${classId}/lectures/${doubt.lectureId}`;
              return (
                <li key={doubt.id} className="flex flex-col gap-1 border-t border-row-line py-3">
                  <Link
                    href={lecturePath}
                    className="-mx-2 flex flex-col gap-0.5 rounded-row px-2 py-0.5 text-ink no-underline hover:bg-surface hover:text-ink"
                  >
                    <span className="text-15 leading-5.25 font-semibold">{doubt.text}</span>
                    <span className="flex flex-wrap items-center gap-2 text-13 text-ink-soft">
                      {t.openDoubtMeta(teacherOverview.votes(doubt.voteCount), doubt.lectureTitle)}
                      {doubt.teacherReply && <Pill variant="neutral">{teacherOverview.repliedInEcho}</Pill>}
                    </span>
                  </Link>
                  {doubt.line && (
                    <DoubtLineLink line={doubt.line} href={`${lecturePath}?view=transcript&line=${doubt.line.id}`} />
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
