import type { LectureOverview, TeacherPracticeSummary } from "@/contracts/teacher";
import { ClassDoubtChecklist } from "./class-doubt-checklist";
import { MostAskedMoments } from "./most-asked-moments";
import { PracticeEditor } from "./practice-editor";
import { PracticeSummary } from "./practice-summary";
import { StuckChart } from "./stuck-chart";

export function OverviewTab({
  overview,
  practiceSummary,
}: {
  overview: LectureOverview;
  practiceSummary: TeacherPracticeSummary;
}) {
  return (
    <div className="flex flex-col gap-7">
      <StuckChart
        stuckByMinute={overview.stuckByMinute}
        asksByMinute={overview.asksByMinute}
        durationMs={overview.lecture.durationMs}
      />
      <div className="grid grid-cols-1 gap-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <MostAskedMoments moments={overview.topMoments} />
        <ClassDoubtChecklist doubts={overview.classDoubts} />
      </div>
      <PracticeEditor lectureId={overview.lecture.id} practice={practiceSummary.practice}>
        <PracticeSummary summary={practiceSummary} />
      </PracticeEditor>
    </div>
  );
}
