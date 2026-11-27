import Link from "next/link";
import { requireSession } from "@/server/auth/session";
import { EmptyState } from "@/components/empty-state";
import { MicIcon } from "@/components/mic-icon";
import { ScreenHeader } from "@/components/screen-header";
import { primaryButton } from "@/components/styles";

export default async function ClassHomePage({ params }: PageProps<"/classes/[classId]">) {
  const { classId } = await params;
  const user = await requireSession();
  const classHref = `/classes/${classId}`;

  return user.role === "teacher" ? <TeacherHome classHref={classHref} /> : <StudentHome classHref={classHref} />;
}

function StudentHome({ classHref }: { classHref: string }) {
  return (
    <>
      <section className="flex flex-col items-center gap-6 pt-2 text-center">
        <p className="rounded-3xl rounded-bl-md bg-paper-raised px-5 py-4 font-serif text-xl leading-snug shadow-sm ring-1 ring-line">
          Hi, I&apos;m Echo. Hold the mic and ask anything from your classes.
        </p>
        <Link
          href={`${classHref}/conversation`}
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

function TeacherHome({ classHref }: { classHref: string }) {
  return (
    <>
      <ScreenHeader title="Lectures" subtitle="Record a class, publish it, and Echo answers from it." />
      <Link href={`${classHref}/record`} className={`${primaryButton} w-full gap-2`}>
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
