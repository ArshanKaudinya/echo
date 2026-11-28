import { LoadingRegion } from "@/components/loading-region";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/** The student home while it loads: a class card the size of a real one, and the join tile. */
export function ClassCardsSkeleton() {
  return (
    <LoadingRegion className="h-full overflow-y-auto">
      <div className="mx-auto flex max-w-260 flex-col gap-6 px-4 pt-6 pb-12 sm:px-8 sm:pt-10">
        <div className="flex flex-col gap-1.5">
          <Skeleton className="my-1.5 h-7 w-48" />
          <Skeleton className="my-1 h-4 w-80 max-w-full" />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <ClassCardPlaceholder />
          <div className="min-h-40 rounded-card border border-dashed border-control-edge" />
        </div>
      </div>
    </LoadingRegion>
  );
}

function ClassCardPlaceholder() {
  return (
    <Card padding={18} className="flex min-h-40 flex-col gap-4">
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
