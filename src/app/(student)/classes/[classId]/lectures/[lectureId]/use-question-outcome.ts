import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { callApi, jsonRequest } from "@/app/call-api";
import { MyQuestionResponse, type MyQuestion, type QuestionOutcomeRequest } from "@/contracts/student";
import { useMessages } from "@/i18n/i18n-provider";
import { useToast } from "@/components/ui/toast";

export type QuestionOutcome = QuestionOutcomeRequest["outcome"];

type QuestionOutcomeOptions = {
  teacherName: string;
  onOutcome: (question: MyQuestion) => void;
  closeSheet?: () => void;
};

/** Records "Got it" or "Still unclear". Closes the sheet before toasting, because a toast is hidden behind an open sheet. */
export function useQuestionOutcome({ teacherName, onOutcome, closeSheet }: QuestionOutcomeOptions) {
  const { doubts } = useMessages();
  const router = useRouter();
  const showToast = useToast();
  const [isPending, startTransition] = useTransition();
  const [requested, setRequested] = useState<QuestionOutcome | null>(null);
  const [failed, setFailed] = useState(false);

  function submit(questionId: string, outcome: QuestionOutcome) {
    setRequested(outcome);
    setFailed(false);
    startTransition(async () => {
      const body: QuestionOutcomeRequest = { outcome };
      const result = await callApi(`/api/questions/${questionId}`, jsonRequest("PATCH", body), MyQuestionResponse);
      if (!result.ok) {
        if (result.failure.status === 409) router.refresh();
        else setFailed(true);
        return;
      }
      onOutcome(result.data.question);
      closeSheet?.();
      showToast(outcome === "understood" ? doubts.understoodToast : doubts.unclearToast(teacherName));
      router.refresh();
    });
  }

  return { pendingOutcome: isPending ? requested : null, failed, submit };
}
