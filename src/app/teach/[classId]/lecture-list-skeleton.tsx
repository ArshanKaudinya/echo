import { cx } from "@/components/ui/cx";
import { Skeleton } from "@/components/ui/skeleton";

const ROW_TITLE_WIDTHS = ["w-4/5", "w-3/5", "w-11/12"];

/** Matches the teacher's `LectureList`: its label and a few lecture rows. `className` is for layout only. */
export function LectureListSkeleton({ className }: { className?: string }) {
  return (
    <div className={cx("flex flex-col gap-0.5", className)}>
      <Skeleton className="mx-2 my-2 h-3 w-24" />
      {ROW_TITLE_WIDTHS.map((width) => (
        <div key={width} className="flex flex-col gap-0.5 p-3">
          <Skeleton className={cx("my-0.75 h-3.5", width)} />
          <Skeleton className="my-0.75 h-3.5 w-24" />
        </div>
      ))}
    </div>
  );
}
