import { LoadingRegion } from "@/components/loading-region";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/** The student home while it loads: two class cards the size of real ones. */
export function ClassCardsSkeleton() {
  return (
    <LoadingRegion className="h-full overflow-y-auto">
      <div className="mx-auto flex max-w-260 flex-col gap-5 px-4 pt-6 pb-10 sm:gap-6 sm:px-6 sm:pt-10">
        <Skeleton className="my-1.5 h-7 w-48 sm:h-8 sm:w-60" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(16rem,1fr))] sm:gap-4">
          <ClassCardPlaceholder />
          <ClassCardPlaceholder />
        </div>
        <Skeleton shape="control" className="h-11 w-37" />
      </div>
    </LoadingRegion>
  );
}

function ClassCardPlaceholder() {
  return (
    <Card padding={18} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <Skeleton className="my-0.75 h-5 w-32" />
        <Skeleton className="my-0.75 h-3.75 w-40" />
      </div>
      <Skeleton className="my-0.75 h-3.75 w-20" />
      <div className="flex flex-col gap-2 border-t border-row-line pt-3.5">
        <Skeleton className="my-0.75 h-3.75 w-52 max-w-full" />
        <Skeleton shape="round" className="h-1 w-full" />
      </div>
    </Card>
  );
}
