import { requireSession } from "@/server/auth/session";
import { EmptyState } from "@/components/empty-state";
import { ScreenHeader } from "@/components/screen-header";

export default async function DoubtWallPage() {
  await requireSession();

  return (
    <>
      <ScreenHeader title="Doubt Wall" subtitle="Your class's doubts, ranked by “Me too” upvotes." />
      <EmptyState>
        No doubts yet. When a doubt is shared, classmates tap “Me too” and the most common ones rise to the top.
      </EmptyState>
    </>
  );
}
