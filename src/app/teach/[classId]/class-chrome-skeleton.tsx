import type { ReactNode } from "react";
import { AppHeader } from "@/components/app-header";
import { Skeleton } from "@/components/ui/skeleton";
import { AccountMenuSkeleton } from "../account-menu-skeleton";

/** The class layout's header, drawn while the class layout itself is still reading the class. */
export function ClassChromeSkeleton({ children }: { children: ReactNode }) {
  return (
    <>
      <AppHeader
        language="en"
        homeHref="/teach"
        classSwitcher={<Skeleton shape="control" className="h-11 w-32 sm:w-57.5" />}
        action={<Skeleton shape="control" className="h-11 w-23 sm:w-44" />}
        account={<AccountMenuSkeleton />}
      />
      <main className="min-h-0 flex-1">{children}</main>
    </>
  );
}
