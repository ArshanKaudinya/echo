import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { callApi, isOffline, jsonPost } from "@/app/call-api";
import {
  PracticeAttemptResponse,
  type PracticeAttemptRequest,
  type PracticeSelfAssessment,
  type StudentPractice,
} from "@/contracts/student";
import { useToast } from "@/components/ui/toast";
import { useMessages } from "@/i18n/i18n-provider";

type PendingRequest = "response" | PracticeSelfAssessment;

/** The server's reply stands in for `practice` only until the refreshed page passes a newer one. */
type Reply = { replaces: StudentPractice; practice: StudentPractice };

/** Sends a try or a rating, then refreshes the page; a refused one refreshes too, because the practice question changed. */
export function usePracticeAttempt({ lectureId, practice }: { lectureId: string; practice: StudentPractice }) {
  const t = useMessages().practice;
  const router = useRouter();
  const showToast = useToast();
  const [isPending, startTransition] = useTransition();
  const [requested, setRequested] = useState<PendingRequest | null>(null);
  const [reply, setReply] = useState<Reply | null>(null);

  function send(body: PracticeAttemptRequest, pending: PendingRequest, onSaved?: () => void) {
    setRequested(pending);
    startTransition(async () => {
      const result = await callApi(`/api/lectures/${lectureId}/practice/attempt`, jsonPost(body), PracticeAttemptResponse);
      if (!result.ok) {
        showToast(isOffline(result.failure) ? t.offline : t.saveFailed);
        if (result.failure.status === 404 || result.failure.status === 409) router.refresh();
        return;
      }
      startTransition(() => {
        setReply({ replaces: practice, practice: result.data.practice });
        onSaved?.();
        router.refresh();
      });
    });
  }

  return {
    practice: reply?.replaces === practice ? reply.practice : practice,
    pendingRequest: isPending ? requested : null,
    submitResponse: (response: string, onSaved: () => void) =>
      send({ revision: practice.revision, response }, "response", onSaved),
    rate: (selfAssessment: PracticeSelfAssessment) => send({ revision: practice.revision, selfAssessment }, selfAssessment),
  };
}
