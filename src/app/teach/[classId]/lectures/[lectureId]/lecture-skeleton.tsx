import { LoadingRegion } from "@/components/loading-region";
import { Card } from "@/components/ui/card";
import { cx } from "@/components/ui/cx";
import { Skeleton } from "@/components/ui/skeleton";
import { LectureListSkeleton } from "../../lecture-list-skeleton";

const CHART_BAR_HEIGHTS = ["h-1/4", "h-3/5", "h-full", "h-2/5", "h-1/5", "h-1/2", "h-1/3", "h-3/4"];

/** A lecture overview while it loads: header, view tabs, the stuck chart and the two lists of rows. */
export function LectureSkeleton() {
  return (
    <LoadingRegion className="h-full min-h-0 flex-1 overflow-hidden sm:grid sm:grid-cols-[260px_minmax(0,1fr)] sm:grid-rows-[minmax(0,1fr)]">
      <div className="hidden flex-col gap-6 border-r border-line px-3 py-3.5 sm:flex">
        <LectureListSkeleton />
        <Card className="mt-auto flex flex-col gap-1.5">
          <Skeleton className="my-0.5 h-3 w-20" />
          <div className="flex items-center justify-between gap-3">
            <Skeleton className="h-5 w-24" />
            <Skeleton shape="control" className="h-11 w-23" />
          </div>
          <Skeleton className="my-0.75 h-3 w-36" />
        </Card>
      </div>
      <div className="flex max-w-260 flex-col gap-7 px-4 pt-5 pb-10 sm:px-8 sm:pt-7 sm:pb-12">
        <Skeleton className="-my-2 h-4 w-28 sm:hidden" />
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
          <div className="flex grow flex-col gap-1">
            <Skeleton className="my-0.75 h-3.75 w-56" />
            <Skeleton className="my-1 h-6 w-64 max-w-full" />
          </div>
          <Skeleton className="my-0.75 h-3.75 w-28" />
        </div>
        <Skeleton shape="control" className="h-12 w-50" />
        <div className="flex flex-col gap-2.5">
          <Skeleton className="my-1 h-4 w-48" />
          <div aria-hidden="true" className="flex h-24 items-end gap-0.75 border-b border-line pb-1">
            {CHART_BAR_HEIGHTS.map((height, index) => (
              <Skeleton key={index} className={cx("flex-1", height)} />
            ))}
          </div>
          <Skeleton className="h-3 w-full" />
        </div>
        <div className="grid grid-cols-1 gap-7 lg:grid-cols-2">
          <RowsPlaceholder titleWidth="w-40" rowWidths={["w-4/5", "w-full", "w-3/5"]} />
          <RowsPlaceholder titleWidth="w-44" rowWidths={["w-2/3", "w-3/4"]} />
        </div>
      </div>
    </LoadingRegion>
  );
}

function RowsPlaceholder({ titleWidth, rowWidths }: { titleWidth: string; rowWidths: string[] }) {
  return (
    <div className="flex flex-col">
      <Skeleton className={cx("mt-1 mb-3.5 h-4", titleWidth)} />
      {rowWidths.map((width) => (
        <div key={width} className="flex flex-col gap-1.5 border-t border-row-line py-3.5">
          <Skeleton className={cx("h-3.75", width)} />
          <Skeleton className="h-3 w-20" />
        </div>
      ))}
    </div>
  );
}
