import { useRouter } from "next/navigation";
import { startTransition, useOptimistic } from "react";
import { TeacherClassDoubtResponse, type TeacherClassDoubt } from "@/contracts/teacher";
import { callApi } from "@/app/call-api";
import { useToast } from "@/components/ui/toast";
import { useMessages } from "@/i18n/i18n-provider";
import { sortClassDoubts } from "./class-doubt-order";

type ClearedChange = { doubtId: string; cleared: boolean };

/** Doubts in checklist order, with ticks shown at once and undone with a toast if the server refuses. */
export function useClearedToggle(doubts: TeacherClassDoubt[]) {
  const router = useRouter();
  const showToast = useToast();
  const failedMessage = useMessages().teacherOverview.clearedToggleFailed;
  const [optimisticDoubts, applyChange] = useOptimistic(doubts, (current, { doubtId, cleared }: ClearedChange) =>
    current.map((doubt) => (doubt.id === doubtId ? { ...doubt, cleared } : doubt)),
  );

  function setCleared(doubtId: string, cleared: boolean) {
    startTransition(async () => {
      applyChange({ doubtId, cleared });
      const result = await callApi(
        `/api/doubts/${doubtId}/cleared`,
        { method: cleared ? "PUT" : "DELETE" },
        TeacherClassDoubtResponse,
      );
      if (!result.ok) {
        showToast(failedMessage);
        return;
      }
      router.refresh();
    });
  }

  return { doubts: sortClassDoubts(optimisticDoubts), setCleared };
}
