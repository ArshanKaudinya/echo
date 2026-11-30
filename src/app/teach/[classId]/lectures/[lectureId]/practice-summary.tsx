import type { TeacherPracticeSummary } from "@/contracts/teacher";
import { getMessages } from "@/i18n/messages";

/** Counts only, for the current question: teachers never see who tried or what they wrote. */
export function PracticeSummary({ summary }: { summary: TeacherPracticeSummary }) {
  const { practice: t, teacherOverview: copy } = getMessages("en");
  return (
    <p className="text-14 leading-5.5 text-ink-soft">
      {summary.triedCount === 0
        ? t.noTriesYet
        : t.summary(summary.triedCount, summary.gotItCount, summary.partlyCount, summary.notYetCount)}
      {summary.revision !== null && summary.revision > 1 && <span className="block">{copy.practiceCountsCurrent}</span>}
    </p>
  );
}
