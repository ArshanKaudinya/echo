import { useTransition } from "react";
import { callApi, jsonPost } from "@/app/call-api";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { KeyMomentResponse, type CreateKeyMomentRequest } from "@/contracts/moments";
import { useMessages } from "@/i18n/i18n-provider";

/** Marks the current point of the recording, untitled; the teacher titles it later on the lecture's transcript. */
export function MarkMomentButton({ lectureId, elapsedMs }: { lectureId: string; elapsedMs: number }) {
  const { record: copy } = useMessages();
  const showToast = useToast();
  const [isMarking, startMarking] = useTransition();

  function mark() {
    const moment: CreateKeyMomentRequest = { atMs: elapsedMs, title: null };
    startMarking(async () => {
      const marked = await callApi(`/api/lectures/${lectureId}/moments`, jsonPost(moment), KeyMomentResponse, "report");
      showToast(marked.ok ? copy.momentMarked : copy.momentNotMarked);
    });
  }

  return (
    <Button variant="quiet" size={44} shape="pill" pending={isMarking} onClick={mark}>
      {copy.markMoment}
    </Button>
  );
}
