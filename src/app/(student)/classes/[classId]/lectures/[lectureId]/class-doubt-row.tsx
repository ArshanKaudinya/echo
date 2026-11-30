import type { ClassDoubt } from "@/contracts/student";
import { formatClock } from "@/app/_shared/format";
import { useMessages } from "@/i18n/i18n-provider";
import { VoteButton } from "./vote-button";

export function ClassDoubtRow({ doubt, onOpen }: { doubt: ClassDoubt; onOpen: () => void }) {
  const { doubts } = useMessages();
  const meta = [
    doubt.citedLine && formatClock(doubt.citedLine.startMs),
    doubt.postedByMe && doubts.sharedByYou,
    doubt.cleared && doubts.takenUpInClass,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <li className="flex items-center gap-2.5 border-t border-row-line py-2.5 first:border-t-0">
      <button
        type="button"
        onClick={onOpen}
        className="flex min-w-0 flex-1 flex-col gap-0.5 text-left hover:opacity-80"
      >
        <span className="text-15 leading-5.25">{doubt.text}</span>
        {meta && <span className="text-12 font-medium text-ink-soft">{meta}</span>}
      </button>
      {!doubt.postedByMe && <VoteButton doubt={doubt} variant="row" />}
    </li>
  );
}
