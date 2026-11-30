import { Card } from "@/components/ui/card";
import { cx } from "@/components/ui/cx";
import { Skeleton } from "@/components/ui/skeleton";

const ROW_TITLE_WIDTHS = ["w-4/5", "w-3/5", "w-11/12", "w-2/3"];

/** Matches `LectureList`: the Continue card below `lg`, then one week of lecture rows. `className` is for layout only. */
export function LectureListSkeleton({ showContinue, className }: { showContinue: boolean; className?: string }) {
  return (
    <div
      className={cx(
        "flex min-h-0 w-full shrink-0 flex-col overflow-hidden bg-canvas lg:w-70 lg:border-r lg:border-line",
        className,
      )}
    >
      <div className="mx-auto flex w-full max-w-160 flex-col">
        {showContinue && (
          <Card className="mx-4 mt-3.5 flex flex-col gap-3 lg:hidden">
            <Skeleton className="my-0.5 h-3 w-20" />
            <div className="flex flex-col gap-0.5">
              <Skeleton className="my-0.75 h-4.5 w-48" />
              <Skeleton className="my-0.75 h-3.75 w-28" />
            </div>
            <div className="flex h-4.5 items-center gap-3">
              <Skeleton shape="round" className="h-1.5 flex-1" />
              <Skeleton className="h-3 w-20" />
            </div>
            <Skeleton shape="control" className="h-12 w-full" />
          </Card>
        )}
        <div className="flex flex-col px-3 pt-1 pb-6">
          <Skeleton className="mx-2 mt-4 mb-1.5 h-3.5 w-20" />
          <div className="flex flex-col gap-0.5">
            {ROW_TITLE_WIDTHS.map((width) => (
              <div key={width} className="flex flex-col gap-px p-3">
                <Skeleton className={cx("my-0.75 h-3.75", width)} />
                <Skeleton className="my-0.75 h-3.5 w-24" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
