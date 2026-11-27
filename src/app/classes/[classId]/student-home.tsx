import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { MicIcon } from "@/components/mic-icon";

export function StudentHome({ classId }: { classId: string }) {
  return (
    <>
      <section className="flex flex-col items-center gap-6 pt-2 text-center">
        <p className="rounded-3xl rounded-bl-md bg-paper-raised px-5 py-4 font-serif text-xl leading-snug shadow-sm ring-1 ring-line">
          Hi, I&apos;m Echo. Hold the mic and ask anything from your classes.
        </p>
        <Link
          href={`/classes/${classId}/conversation`}
          className="flex size-36 flex-col items-center justify-center gap-1 rounded-full bg-accent text-paper shadow-lg ring-8 ring-accent-soft hover:bg-accent-deep"
        >
          <MicIcon className="size-14" />
          <span className="font-semibold">Ask Echo</span>
        </Link>
      </section>

      <section className="space-y-3">
        <h2 className="font-serif text-xl font-semibold">Your teacher&apos;s classes</h2>
        <EmptyState>Your teacher hasn&apos;t shared a class yet.</EmptyState>
      </section>
    </>
  );
}
