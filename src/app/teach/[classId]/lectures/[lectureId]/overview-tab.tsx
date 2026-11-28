import type { LectureOverview } from "@/contracts/teacher";
import { ClassDoubtChecklist } from "./class-doubt-checklist";
import { MostAskedMoments } from "./most-asked-moments";
import { StuckChart } from "./stuck-chart";

export function OverviewTab({ overview }: { overview: LectureOverview }) {
  return (
    <div className="flex flex-col gap-7">
      <StuckChart stuckByMinute={overview.stuckByMinute} durationMs={overview.lecture.durationMs} />
      <div className="grid grid-cols-1 gap-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <MostAskedMoments moments={overview.topMoments} />
        <ClassDoubtChecklist doubts={overview.classDoubts} />
      </div>
    </div>
  );
}
