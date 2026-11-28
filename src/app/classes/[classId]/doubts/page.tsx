import { notFound } from "next/navigation";
import { Id } from "@/contracts/common";
import type { Doubt, DoubtWallResponse } from "@/contracts/doubts";
import type { SessionUser } from "@/contracts/session";
import { requireSession } from "@/server/auth/session";
import { loadDoubtWall } from "@/server/doubts/doubt-wall";
import { DatabaseUnavailableNotice } from "@/components/database-unavailable-notice";
import { EmptyState } from "@/components/empty-state";
import { ScreenHeader } from "@/components/screen-header";
import { card } from "@/components/styles";
import { MeTooButton } from "./me-too-button";
import { RemoveDoubtButton } from "./remove-doubt-button";

export default async function DoubtWallPage({ params }: PageProps<"/classes/[classId]/doubts">) {
  const { classId } = await params;
  if (!Id.safeParse(classId).success) notFound();
  const user = await requireSession();

  let wall: DoubtWallResponse | null;
  try {
    wall = await loadDoubtWall(classId, user);
  } catch (error) {
    console.error("[doubts] could not load the Doubt Wall", error);
    return <DatabaseUnavailableNotice />;
  }
  if (!wall) notFound();

  return (
    <>
      <ScreenHeader title="Doubt Wall" subtitle="Your class's doubts, ranked by “Me too” upvotes." />

      {wall.pinnedFaqs.length > 0 && (
        <section aria-labelledby="pinned-faqs" className="space-y-3">
          <h2 id="pinned-faqs" className="font-serif text-xl font-semibold">
            Pinned by your teacher
          </h2>
          <ul className="space-y-3">
            {wall.pinnedFaqs.map((faq) => (
              <li key={faq.id} className="space-y-2 rounded-2xl border border-accent/40 bg-accent-soft p-5">
                <p className="font-semibold">{faq.question}</p>
                <p>{faq.answer}</p>
                <p className="text-sm text-ink-soft">From {faq.lectureTopic}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {wall.doubts.length === 0 ? (
        <EmptyState>
          No doubts yet. When a doubt is shared, classmates tap “Me too” and the most common ones rise to the top.
        </EmptyState>
      ) : (
        <ol aria-label="Doubts" className="space-y-3">
          {wall.doubts.map((doubt) => (
            <li key={doubt.id} className={`${card} space-y-3`}>
              <p className="text-lg leading-snug">{doubt.text}</p>
              <DoubtFooter doubt={doubt} viewer={user} />
            </li>
          ))}
        </ol>
      )}
    </>
  );
}

function classmates(count: number): string {
  return count === 1 ? "1 classmate" : `${count} classmates`;
}

function DoubtFooter({ doubt, viewer }: { doubt: Doubt; viewer: SessionUser }) {
  if (viewer.role === "teacher") {
    return (
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-ink-soft">
          “Me too” from <span className="font-semibold text-ink tabular-nums">{classmates(doubt.meTooCount)}</span>
        </p>
        <RemoveDoubtButton doubtId={doubt.id} />
      </div>
    );
  }
  if (doubt.postedByMe) {
    return (
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-accent-deep">Your doubt · {classmates(doubt.meTooCount)} too</p>
        <button
          type="button"
          disabled
          className="inline-flex min-h-11 cursor-not-allowed items-center rounded-full border border-line px-4 text-sm font-semibold text-ink-soft"
        >
          Me too
        </button>
      </div>
    );
  }
  return (
    <div className="flex justify-end">
      <MeTooButton doubtId={doubt.id} initial={{ meTooCount: doubt.meTooCount, meTooByMe: doubt.meTooByMe }} />
    </div>
  );
}
