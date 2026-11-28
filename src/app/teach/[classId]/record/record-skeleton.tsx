import { LoadingRegion } from "@/components/loading-region";
import { Skeleton } from "@/components/ui/skeleton";

/** The record screen while it loads: heading, topic field and the record card. */
export function RecordSkeleton() {
  return (
    <LoadingRegion className="h-full overflow-hidden">
      <div className="mx-auto flex max-w-160 flex-col gap-5 px-5 pt-8 pb-12">
        <div className="flex flex-col gap-1">
          <Skeleton className="my-1.75 h-7 w-56" />
          <Skeleton className="my-1 h-4 w-80 max-w-full" />
        </div>
        <div className="flex flex-col gap-1.5">
          <Skeleton className="my-1 h-3.75 w-12" />
          <Skeleton shape="control" className="h-12 w-full" />
        </div>
        <div className="flex flex-col items-center gap-3.5 rounded-record border border-line bg-surface px-5 py-7">
          <Skeleton shape="round" className="size-24" />
          <Skeleton className="my-2 h-7 w-20" />
          <Skeleton className="my-1 h-3.75 w-72 max-w-full" />
        </div>
      </div>
    </LoadingRegion>
  );
}
