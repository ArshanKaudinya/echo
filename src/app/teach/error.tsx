"use client";

import { AppHeader } from "@/components/app-header";
import { RouteError } from "@/components/route-error";

/** The teacher layout has no header of its own (home and each class bring theirs), so this one draws it. */
export default function TeacherError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <>
      <AppHeader language="en" homeHref="/teach" account={null} />
      <main className="min-h-0 flex-1">
        <RouteError error={error} retry={retry} homeHref="/teach" />
      </main>
    </>
  );
}
