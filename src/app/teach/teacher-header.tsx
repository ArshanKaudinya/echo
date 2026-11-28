import type { ReactNode } from "react";
import { SignOutButton } from "@/components/sign-out-button";

type TeacherHeaderProps = { teacherName: string; classPicker?: ReactNode; tabs?: ReactNode };

/** The wide header from `sm`, the narrow one below it. Both hide while recording. */
export function TeacherHeader({ teacherName, classPicker, tabs }: TeacherHeaderProps) {
  return (
    <>
      <header className="hidden min-h-15 shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-line bg-surface px-5 sm:flex sm:in-data-recording:hidden">
        <div className="flex min-w-0 items-center gap-3">
          <p className="truncate font-serif text-20 font-semibold">{teacherName}</p>
          {classPicker}
        </div>
        <div className="flex h-15 items-center gap-5">
          {tabs}
          <SignOutButton role="teacher" />
        </div>
      </header>
      <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-line bg-surface pr-3 pl-4.5 sm:hidden in-data-recording:hidden">
        <p className="truncate font-serif text-21 font-semibold">{teacherName}</p>
        <SignOutButton role="teacher" />
      </header>
    </>
  );
}
