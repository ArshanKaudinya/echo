import type { ClassDoubt } from "@/contracts/student";
import { cx } from "@/components/ui/cx";
import { useMessages } from "@/i18n/i18n-provider";
import { useVote } from "./use-vote";

export type VoteButtonVariant = "row" | "sheet" | "panel";

const variantClass: Record<VoteButtonVariant, string> = {
  row: "h-11 min-w-14 shrink-0 gap-1.25 rounded-row px-2.5 text-14",
  sheet: "h-13 w-full rounded-control px-4 text-15",
  panel: "h-11 w-full rounded-control px-4 text-15",
};

const unvotedEdgeClass: Record<VoteButtonVariant, string> = {
  row: "border-control-edge",
  sheet: "border-ink",
  panel: "border-ink",
};

export function VoteButton({ doubt, variant }: { doubt: ClassDoubt; variant: VoteButtonVariant }) {
  const { doubts } = useMessages();
  const { voted, count, toggle } = useVote(doubt);

  return (
    <button
      type="button"
      aria-pressed={voted}
      aria-label={variant === "row" ? doubts.voteForDoubt : undefined}
      onClick={toggle}
      className={cx(
        "inline-flex items-center justify-center border-strong font-semibold",
        variantClass[variant],
        voted ? "border-success-edge bg-success text-success-ink" : cx("bg-surface text-ink", unvotedEdgeClass[variant]),
      )}
    >
      {variant === "row" ? (
        <>
          <span aria-hidden="true" className="text-11">
            {voted ? "✓" : "▲"}
          </span>
          {count}
        </>
      ) : voted ? (
        doubts.youVoted(count)
      ) : (
        doubts.meToo(count)
      )}
    </button>
  );
}
