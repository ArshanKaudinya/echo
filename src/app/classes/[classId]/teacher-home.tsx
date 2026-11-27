import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { ScreenHeader } from "@/components/screen-header";
import { primaryButton } from "@/components/styles";

export function TeacherHome({ classId }: { classId: string }) {
  return (
    <>
      <ScreenHeader title="Lectures" subtitle="Record a class, publish it, and Echo answers from it." />
      <Link href={`/classes/${classId}/record`} className={`${primaryButton} w-full gap-2`}>
        <span aria-hidden="true" className="size-3 rounded-full bg-paper" />
        Start class
      </Link>
      <EmptyState>
        No lectures yet. Each lecture you publish appears here with a link to its Insights: where students got stuck
        and the FAQs Echo drafts for you.
      </EmptyState>
    </>
  );
}
