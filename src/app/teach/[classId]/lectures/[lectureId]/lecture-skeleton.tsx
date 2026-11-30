import { LoadingRegion } from "@/components/loading-region";
import { cx } from "@/components/ui/cx";
import { Skeleton } from "@/components/ui/skeleton";
import { LectureListColumnSkeleton } from "../../lecture-list-skeleton";

const TAB_WIDTHS = ["w-28", "w-16", "w-24", "w-20"];
const DOUBT_WIDTHS = ["w-4/5", "w-3/5", "w-2/3"];

/** A lecture page while it loads: header, the view tabs and the rows of the default view, Needs a reply. */
export function LectureSkeleton() {
  return (
    <LoadingRegion className="h-full min-h-0 flex-1 overflow-hidden sm:grid sm:grid-cols-[260px_minmax(0,1fr)] sm:grid-rows-[minmax(0,1fr)]">
      <LectureListColumnSkeleton className="hidden sm:flex" />
      <div className="flex max-w-260 flex-col gap-7 px-4 pt-5 pb-10 sm:px-8 sm:pt-7 sm:pb-12">
        <Skeleton className="-my-2 h-4 w-28 sm:hidden" />
        <div className="flex flex-col gap-1">
          <Skeleton className="my-0.75 h-3.75 w-72 max-w-full" />
          <Skeleton className="my-1 h-6 w-64 max-w-full" />
        </div>
        <div className="flex flex-col gap-5">
          <div className="flex h-12 items-center gap-4 overflow-hidden border-b border-line">
            {TAB_WIDTHS.map((width) => (
              <Skeleton key={width} className={cx("h-4 shrink-0", width)} />
            ))}
          </div>
          <div className="flex max-w-160 flex-col">
            {DOUBT_WIDTHS.map((width) => (
              <div key={width} className="flex flex-col gap-2.5 border-t border-row-line py-4 first:border-t-0 first:pt-0">
                <Skeleton className={cx("h-4", width)} />
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-3 w-full" />
                <Skeleton shape="control" className="h-9 w-48" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </LoadingRegion>
  );
}
