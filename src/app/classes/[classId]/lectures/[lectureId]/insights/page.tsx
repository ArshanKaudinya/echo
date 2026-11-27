import { notFound } from "next/navigation";
import { Id } from "@/contracts/common";
import { INSIGHT_BUCKET_MINUTES } from "@/contracts/enums";
import { requireSession } from "@/server/auth/session";
import { EmptyState } from "@/components/empty-state";
import { ScreenHeader } from "@/components/screen-header";
import { WrongRoleNotice } from "@/components/wrong-role-notice";

export default async function InsightsPage({ params }: PageProps<"/classes/[classId]/lectures/[lectureId]/insights">) {
  const { classId, lectureId } = await params;
  if (!Id.safeParse(lectureId).success) notFound();
  const user = await requireSession();
  if (user.role !== "teacher") return <WrongRoleNotice intendedRole="teacher" backHref={`/classes/${classId}`} />;

  return (
    <>
      <ScreenHeader title="Insights" subtitle="Where students got stuck in this lecture." />

      <section className="space-y-3">
        <h2 className="font-serif text-xl font-semibold">Doubts per {INSIGHT_BUCKET_MINUTES}-minute stretch</h2>
        <div className="flex h-40 items-end rounded-2xl border border-line bg-paper-raised p-4">
          <p className="w-full border-t border-line pt-2 text-center text-sm text-ink-soft">
            No doubts for this lecture yet.
          </p>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="font-serif text-xl font-semibold">Drafted FAQs</h2>
        <EmptyState>
          Echo drafts FAQs from this lecture&apos;s top doubts. Approve one to pin it to the Doubt Wall, or Edit it
          first.
        </EmptyState>
      </section>

      <section className="space-y-3">
        <h2 className="font-serif text-xl font-semibold">Echo&apos;s answers</h2>
        <EmptyState>Answers Echo gave students appear here. Use Edit answer to correct one.</EmptyState>
      </section>
    </>
  );
}
