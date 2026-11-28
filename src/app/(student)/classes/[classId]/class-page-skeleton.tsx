import { LoadingRegion } from "@/components/loading-region";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { LectureListSkeleton } from "./lecture-list-skeleton";

/** A class's lectures while they load: the list column and, from `sm`, the overview pane. */
export function ClassPageSkeleton() {
  return (
    <LoadingRegion className="flex h-full min-h-0">
      <LectureListSkeleton showContinue />
      <div className="hidden min-w-0 flex-1 overflow-hidden bg-paper sm:block">
        <div className="mx-auto flex max-w-160 flex-col gap-6 px-8 pt-10 pb-12 lg:px-12">
          <div className="flex flex-col gap-1">
            <Skeleton className="my-1 h-7 w-48" />
            <Skeleton className="my-0.75 h-4 w-44" />
          </div>
          <Card padding={18} className="flex flex-col gap-4">
            <Skeleton className="my-0.5 h-3 w-20" />
            <div className="flex flex-col gap-0.5">
              <Skeleton className="my-0.5 h-6 w-64" />
              <Skeleton className="my-0.75 h-3.75 w-28" />
            </div>
            <div className="flex h-4.5 items-center gap-3">
              <Skeleton shape="round" className="h-1.5 flex-1" />
              <Skeleton className="h-3 w-20" />
            </div>
            <Skeleton shape="control" className="h-12 w-28" />
          </Card>
        </div>
      </div>
    </LoadingRegion>
  );
}
