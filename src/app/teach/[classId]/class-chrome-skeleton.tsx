import type { ReactNode } from "react";
import { AppHeader } from "@/components/app-header";
import { Skeleton } from "@/components/ui/skeleton";
import { AccountMenuSkeleton } from "../account-menu-skeleton";

/** The class layout's header and phone nav, drawn while the class layout itself is still reading the class. */
export function ClassChromeSkeleton({ children }: { children: ReactNode }) {
  return (
    <>
      <AppHeader
        language="en"
        homeHref="/teach"
        classSwitcher={<Skeleton shape="control" className="h-11 w-45 sm:w-57.5" />}
        tabs={
          <span className="flex h-15 items-center gap-5">
            <Skeleton className="h-3.5 w-15" />
            <Skeleton className="h-3.5 w-12" />
          </span>
        }
        account={<AccountMenuSkeleton />}
      />
      <main className="min-h-0 flex-1">{children}</main>
      <span
        aria-hidden="true"
        className="box-content h-15 shrink-0 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] sm:hidden"
      />
    </>
  );
}
