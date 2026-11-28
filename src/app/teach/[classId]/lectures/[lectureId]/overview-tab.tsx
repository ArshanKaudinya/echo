import type { LectureOverview } from "@/contracts/teacher";

/** Placeholder from the wave-2 setup; agent S8b replaces the body. The page passes the whole overview. */
export function OverviewTab({ overview }: { overview: LectureOverview }) {
  return <div data-lecture={overview.lecture.id} />;
}
