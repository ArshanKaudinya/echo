import { Card } from "@/components/ui/card";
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

/** Matches `ClassCard`. */
export function ClassCardSkeleton({ className }: { className?: string }) {
  return (
    <Card className={cx("flex flex-col gap-3.5", className)}>
      <div className="flex flex-col gap-1">
        <Skeleton className="my-0.5 h-3 w-20" />
        <Skeleton className="my-1 h-6 w-36" />
        <Skeleton className="my-0.75 h-3.5 w-28" />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Skeleton shape="control" className="col-span-2 h-11" />
        <Skeleton shape="control" className="h-11" />
        <Skeleton shape="control" className="h-11" />
      </div>
      <Skeleton className="mx-auto my-1.5 h-3.5 w-40" />
    </Card>
  );
}

/** Matches `LectureListColumn`. */
export function LectureListColumnSkeleton({ className }: { className?: string }) {
  return (
    <div className={cx("flex-col gap-6 border-line px-3 py-3.5 sm:border-r", className)}>
      <LectureListSkeleton />
      <ClassCardSkeleton className="mt-auto" />
    </div>
  );
}
