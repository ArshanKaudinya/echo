import type { ReactNode } from "react";
import { LoadingRegion } from "@/components/loading-region";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/** Settings while they load: the account, language, reading and classes sections. */
export function SettingsSkeleton() {
  return (
    <LoadingRegion className="h-full overflow-y-auto">
      <div className="mx-auto flex max-w-140 flex-col gap-5.5 px-4 pt-6 pb-[calc(var(--spacing)*16+env(safe-area-inset-bottom))]">
        <Skeleton className="my-1.75 h-7 w-36" />
        <SectionPlaceholder>
          <Card className="flex items-center justify-between gap-3">
            <div className="flex flex-col">
              <Skeleton className="my-1 h-4.5 w-36" />
              <Skeleton className="my-0.75 h-3.75 w-16" />
            </div>
            <Skeleton shape="control" className="h-11 w-22" />
          </Card>
        </SectionPlaceholder>
        <SectionPlaceholder>
          <Card className="flex flex-col gap-4">
            <SegmentedPlaceholder />
            <SegmentedPlaceholder />
          </Card>
        </SectionPlaceholder>
        <SectionPlaceholder>
          <Card padding={0} className="flex items-center justify-between px-4 py-3.5">
            <Skeleton className="my-0.75 h-4 w-20" />
            <Skeleton shape="control" className="h-11 w-36" />
          </Card>
        </SectionPlaceholder>
        <SectionPlaceholder>
          <Card padding={0}>
            <div className="flex min-h-15 flex-col justify-center gap-1 border-b border-line px-4 py-3">
              <Skeleton className="h-3.75 w-40" />
              <Skeleton className="h-3.5 w-24" />
            </div>
            <div className="flex items-end gap-2 p-4">
              <Skeleton shape="control" className="h-12 flex-1" />
              <Skeleton shape="control" className="h-12 w-20" />
            </div>
          </Card>
        </SectionPlaceholder>
      </div>
    </LoadingRegion>
  );
}

function SectionPlaceholder({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <Skeleton className="mx-1 my-0.5 h-3 w-20" />
      {children}
    </div>
  );
}

function SegmentedPlaceholder() {
  return (
    <div className="flex flex-col gap-2">
      <Skeleton className="my-1 h-4 w-32" />
      <Skeleton shape="control" className="h-12 w-full" />
    </div>
  );
}
