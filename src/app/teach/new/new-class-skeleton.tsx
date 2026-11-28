import { AppHeader } from "@/components/app-header";
import { LoadingRegion } from "@/components/loading-region";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { AccountMenuSkeleton } from "../account-menu-skeleton";

/** "Create a class" while it loads. The page draws its own header, so this draws one too. */
export function NewClassSkeleton() {
  return (
    <>
      <AppHeader language="en" homeHref="/teach" account={<AccountMenuSkeleton />} />
      <LoadingRegion className="min-h-0 flex-1 overflow-hidden">
        <div className="mx-auto flex max-w-120 flex-col gap-6 px-4 pt-8 pb-12 sm:pt-14">
          <Card padding={18} className="flex flex-col gap-5">
            <Skeleton className="my-1 h-6 w-44" />
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <Skeleton className="my-1 h-3.75 w-24" />
                <Skeleton shape="control" className="h-12 w-full" />
              </div>
              <div className="flex flex-col gap-1.5">
                <Skeleton className="my-1 h-3.75 w-20" />
                <Skeleton shape="control" className="h-12 w-full" />
              </div>
              <Skeleton shape="control" className="h-12 w-full" />
            </div>
          </Card>
        </div>
      </LoadingRegion>
    </>
  );
}
