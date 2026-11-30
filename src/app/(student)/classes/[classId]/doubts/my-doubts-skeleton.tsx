import { LoadingRegion } from "@/components/loading-region";
import { Card } from "@/components/ui/card";
import { cx } from "@/components/ui/cx";
import { Skeleton } from "@/components/ui/skeleton";

/** Widths of the placeholder tabs and of the placeholder doubts in the first tab. */
const TAB_WIDTHS = ["w-20", "w-24", "w-20"];
const TITLE_WIDTHS = ["w-4/5", "w-3/5", "w-2/3"];

/** My doubts while they load: the title and subtitle, the tab bar and one list of doubt rows. */
export function MyDoubtsSkeleton() {
  return (
    <LoadingRegion className="h-full overflow-y-auto">
      <div className="mx-auto flex max-w-180 flex-col gap-5.5 px-4 pt-6 pb-10">
        <div className="flex flex-col gap-1">
          <Skeleton className="my-1.5 h-6 w-36 sm:my-1.75 sm:h-7 sm:w-44" />
          <Skeleton className="my-1 h-4 w-32" />
        </div>
        <div className="flex flex-col gap-4">
          <div className="flex h-12 items-center gap-5 border-b border-line">
            {TAB_WIDTHS.map((width, index) => (
              <Skeleton key={index} className={cx("h-4", width)} />
            ))}
          </div>
          <Card padding={0}>
            {TITLE_WIDTHS.map((width) => (
              <div key={width} className="flex flex-col gap-1.5 border-t border-row-line px-4 py-3.5 first:border-t-0">
                <Skeleton className={cx("my-0.75 h-4", width)} />
                <Skeleton className="h-3 w-32" />
              </div>
            ))}
          </Card>
        </div>
      </div>
    </LoadingRegion>
  );
}
