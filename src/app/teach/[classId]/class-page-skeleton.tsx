import { LoadingRegion } from "@/components/loading-region";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { LectureListSkeleton } from "./lecture-list-skeleton";

/** A class page while it loads: heading, lecture list, the record card and the class code card. */
export function ClassPageSkeleton() {
  return (
    <LoadingRegion className="h-full overflow-hidden sm:grid sm:grid-cols-[260px_minmax(0,1fr)] sm:grid-rows-[auto_minmax(0,1fr)]">
      <div className="flex flex-col gap-4 px-4 pt-6 sm:col-start-2 sm:row-start-1 sm:px-8 sm:pt-7">
        <div className="flex items-start justify-between gap-4">
          <div className="flex flex-col gap-0.5">
            <Skeleton className="my-1 h-6 w-40" />
            <Skeleton className="my-0.75 h-4 w-20" />
          </div>
          <Skeleton shape="control" className="h-9 w-13.5" />
        </div>
        <Skeleton shape="control" className="h-12 w-full sm:hidden" />
      </div>
      <LectureListSkeleton className="px-2 pt-6 sm:col-start-1 sm:row-span-2 sm:row-start-1 sm:border-r sm:border-line sm:px-3 sm:pt-3.5 sm:pb-6" />
      <div className="grid max-w-260 content-start items-start gap-4 px-4 pt-6 pb-12 sm:col-start-2 sm:row-start-2 sm:px-8 lg:grid-cols-2">
        <Card padding={18} className="hidden flex-col gap-3 sm:flex">
          <Skeleton className="my-1 h-5 w-44" />
          <div className="flex flex-col">
            <Skeleton className="my-1 h-3.75 w-full" />
            <Skeleton className="my-1 h-3.75 w-1/2" />
          </div>
          <Skeleton shape="control" className="h-12 w-37" />
        </Card>
        <Card padding={18} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Skeleton className="my-0.5 h-3 w-20" />
            <Skeleton className="my-1 h-7 w-44" />
            <Skeleton className="my-0.75 h-3.75 w-32" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Skeleton shape="control" className="col-span-2 h-11" />
            <Skeleton shape="control" className="h-11" />
            <Skeleton shape="control" className="h-11" />
          </div>
        </Card>
      </div>
    </LoadingRegion>
  );
}
