import { LoadingRegion } from "@/components/loading-region";
import { Card } from "@/components/ui/card";
import { cx } from "@/components/ui/cx";
import { Skeleton } from "@/components/ui/skeleton";

/** Title widths of the placeholder doubts, one list per group. */
const GROUPS = [["w-4/5"], ["w-3/5", "w-2/3"]];

/** My doubts while they load: two groups of doubt rows. */
export function MyDoubtsSkeleton() {
  return (
    <LoadingRegion className="h-full overflow-y-auto">
      <div className="mx-auto flex max-w-180 flex-col gap-5.5 px-4 pt-6 pb-10">
        <Skeleton className="my-1.5 h-6 w-36 sm:my-1.75 sm:h-7 sm:w-44" />
        {GROUPS.map((titleWidths) => (
          <div key={titleWidths.join()} className="flex flex-col gap-2">
            <Skeleton className="mx-1 my-0.5 h-3 w-28" />
            <Card padding={0}>
              {titleWidths.map((width) => (
                <div key={width} className="flex flex-col gap-1.5 border-t border-row-line px-4 py-3.5 first:border-t-0">
                  <Skeleton className={cx("my-0.75 h-4", width)} />
                  <div className="flex items-center gap-2">
                    <Skeleton shape="round" className="h-6 w-24" />
                    <Skeleton className="h-3 w-32" />
                  </div>
                </div>
              ))}
            </Card>
          </div>
        ))}
      </div>
    </LoadingRegion>
  );
}
