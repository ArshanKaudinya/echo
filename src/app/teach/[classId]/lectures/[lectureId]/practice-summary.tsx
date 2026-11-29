import type { TeacherPracticeSummary } from "@/contracts/teacher";
import { getMessages } from "@/i18n/messages";

/** Counts only: teachers never see who tried or what they wrote. */
export function PracticeSummary({ summary }: { summary: TeacherPracticeSummary }) {
  const t = getMessages("en").practice;
  return (
    <p className="text-14 leading-5.5 text-ink-soft">
      {summary.triedCount === 0
        ? t.noTriesYet
        : t.summary(summary.triedCount, summary.gotItCount, summary.partlyCount, summary.notYetCount)}
    </p>
  );
}
