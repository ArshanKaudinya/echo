import { AppHeader } from "@/components/app-header";
import { LoadingRegion } from "@/components/loading-region";
import { Skeleton } from "@/components/ui/skeleton";
import { AccountMenuSkeleton } from "./account-menu-skeleton";

/** The teacher home while it loads. The home page draws its own header, so this draws one too. */
export function TeacherHomeSkeleton() {
  return (
    <>
      <AppHeader language="en" homeHref="/teach" account={<AccountMenuSkeleton />} />
      <LoadingRegion className="min-h-0 flex-1 overflow-hidden">
        <div className="mx-auto flex max-w-260 flex-col gap-6 px-4 pt-6 pb-12 sm:px-8 sm:pt-10">
          <div className="flex flex-col gap-1.5">
            <Skeleton className="my-1 h-7 w-44" />
            <Skeleton className="my-0.75 h-4 w-full max-w-120" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <ClassTilePlaceholder />
            <ClassTilePlaceholder />
          </div>
        </div>
      </LoadingRegion>
    </>
  );
}

function ClassTilePlaceholder() {
  return (
    <div className="flex min-h-40 flex-col gap-5 rounded-card border border-line bg-surface p-4.5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <Skeleton className="my-1 h-5 w-32" />
          <Skeleton className="my-0.75 h-3.75 w-20" />
        </div>
        <Skeleton shape="control" className="h-7 w-19" />
      </div>
      <div className="mt-auto border-t border-row-line pt-3.5">
        <Skeleton className="my-1 h-3.75 w-56 max-w-full" />
      </div>
    </div>
  );
}
