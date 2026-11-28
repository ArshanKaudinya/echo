import { Skeleton } from "@/components/ui/skeleton";

/** Stands in for the account menu trigger in a header drawn before the teacher's session is read. */
export function AccountMenuSkeleton() {
  return (
    <span className="flex h-11 items-center gap-2">
      <Skeleton shape="round" className="size-9" />
      <Skeleton className="mr-2 hidden h-3.5 w-16 lg:block" />
    </span>
  );
}
