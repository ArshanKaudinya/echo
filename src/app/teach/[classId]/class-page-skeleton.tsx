import { LoadingRegion } from "@/components/loading-region";
import { cx } from "@/components/ui/cx";
import { Skeleton } from "@/components/ui/skeleton";
import { LectureListColumnSkeleton } from "./lecture-list-skeleton";

const DOUBT_WIDTHS = ["w-4/5", "w-3/5", "w-2/3"];

/** A class page while it loads: from `sm`, the lecture column beside the doubts to take up; on phones, the column. */
export function ClassPageSkeleton() {
  return (
    <LoadingRegion className="h-full overflow-hidden sm:grid sm:grid-cols-[260px_minmax(0,1fr)] sm:grid-rows-[minmax(0,1fr)]">
      <div className="hidden flex-col px-8 pt-7 sm:col-start-2 sm:row-start-1 sm:flex *:max-w-160">
        <Skeleton className="my-1 h-4 w-52" />
        <Skeleton className="mt-2 mb-3.5 h-3.5 w-full" />
        {DOUBT_WIDTHS.map((width) => (
          <div key={width} className="flex flex-col gap-1.5 border-t border-row-line py-3.5">
            <Skeleton className={cx("h-3.75", width)} />
            <Skeleton className="h-3 w-40" />
          </div>
        ))}
      </div>
      <LectureListColumnSkeleton className="flex h-full sm:col-start-1 sm:row-start-1" />
    </LoadingRegion>
  );
}
