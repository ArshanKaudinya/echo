import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { callApi, jsonPost } from "@/app/call-api";
import { MyQuestionResponse, type MyQuestion, type ShareQuestionRequest } from "@/contracts/student";
import { useMessages } from "@/i18n/i18n-provider";
import { useToast } from "@/components/ui/toast";

type ShareQuestionOptions = {
  teacherName: string;
  onShared: (question: MyQuestion) => void;
  closeSheets: () => void;
};

/** Adds the student's question to the class doubts, worded as they edited it. Closes the sheets before toasting. */
export function useShareQuestion({ teacherName, onShared, closeSheets }: ShareQuestionOptions) {
  const { doubts } = useMessages();
  const router = useRouter();
  const showToast = useToast();
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);

  function share(questionId: string, text: string) {
    setFailed(false);
    startTransition(async () => {
      const body: ShareQuestionRequest = { text };
      const result = await callApi(`/api/questions/${questionId}/share`, jsonPost(body), MyQuestionResponse);
      if (!result.ok) {
        if (result.failure.status !== 409) {
          setFailed(true);
          return;
        }
        closeSheets();
        router.refresh();
        return;
      }
      onShared(result.data.question);
      closeSheets();
      showToast(doubts.sharedToast(teacherName));
      router.refresh();
    });
  }

  return { pending, failed, share };
}
