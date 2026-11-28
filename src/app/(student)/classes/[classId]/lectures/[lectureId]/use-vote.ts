import { useRouter } from "next/navigation";
import { useOptimistic, useTransition } from "react";
import { callApi } from "@/app/call-api";
import { ClassDoubtResponse, type ClassDoubt } from "@/contracts/student";
import { useMessages } from "@/i18n/i18n-provider";
import { useToast } from "@/components/ui/toast";

type Vote = { voted: boolean; count: number };

/** A "me too" vote that flips instantly; the server's count replaces it once the page refreshes. */
export function useVote(doubt: ClassDoubt) {
  const { doubts } = useMessages();
  const router = useRouter();
  const showToast = useToast();
  const [, startTransition] = useTransition();
  const [vote, setOptimisticVote] = useOptimistic<Vote>({ voted: doubt.votedByMe, count: doubt.voteCount });

  function toggle() {
    const voted = !vote.voted;
    const count = vote.count + (voted ? 1 : -1);
    startTransition(async () => {
      setOptimisticVote({ voted, count });
      const result = await callApi(
        `/api/doubts/${doubt.id}/vote`,
        { method: voted ? "PUT" : "DELETE" },
        ClassDoubtResponse,
      );
      if (!result.ok) {
        showToast(doubts.voteFailed);
        return;
      }
      if (voted) showToast(doubts.votedToast);
      router.refresh();
    });
  }

  return { voted: vote.voted, count: vote.count, toggle };
}
