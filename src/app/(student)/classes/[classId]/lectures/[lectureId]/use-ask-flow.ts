import { useRouter } from "next/navigation";
import { startTransition, useRef, useState } from "react";
import { callApi, isOffline, jsonPost, type ApiFailure } from "@/app/call-api";
import { MIN_ANSWER_LOADER_MS } from "@/contracts/enums";
import type { LineRef } from "@/contracts/lines";
import { MyQuestionResponse, type AskAboutLectureRequest, type MyQuestion } from "@/contracts/student";
import { useMessages } from "@/i18n/i18n-provider";
import type { Messages } from "@/i18n/messages";

export type ActiveAsk =
  | { status: "loading"; text: string; contextLine: LineRef | null }
  | { status: "answered"; question: MyQuestion }
  | { status: "failed"; text: string; contextLine: LineRef | null; heardText: string; message: string };

export function useAskFlow({ lectureId }: { lectureId: string }) {
  const router = useRouter();
  const t = useMessages().ask;
  const [active, setActive] = useState<ActiveAsk | null>(null);
  const latestAsk = useRef(0);

  async function ask(text: string, contextLine: LineRef | null, heardText = ""): Promise<void> {
    const question = text.trim();
    if (!question) return;
    const thisAsk = ++latestAsk.current;
    setActive({ status: "loading", text: question, contextLine });

    const request: AskAboutLectureRequest = {
      requestId: crypto.randomUUID(),
      heardText,
      text: question,
      contextLineId: contextLine?.id ?? null,
    };
    const [result] = await Promise.all([
      callApi(`/api/lectures/${lectureId}/questions`, jsonPost(request), MyQuestionResponse),
      new Promise((resolve) => setTimeout(resolve, MIN_ANSWER_LOADER_MS)),
    ]);
    if (thisAsk !== latestAsk.current) return;

    if (!result.ok) {
      setActive({ status: "failed", text: question, contextLine, heardText, message: failureMessage(result.failure, t) });
      return;
    }
    setActive({ status: "answered", question: result.data.question });
    startTransition(() => router.refresh());
  }

  /** Asks the failed question again, with the same context line and voice transcript. */
  function retry() {
    if (active?.status !== "failed") return;
    void ask(active.text, active.contextLine, active.heardText);
  }

  function dismiss() {
    latestAsk.current++;
    setActive(null);
  }

  return { active, ask, retry, dismiss };
}

function failureMessage(failure: ApiFailure, t: Messages["ask"]): string {
  if (isOffline(failure)) return t.offline;
  if (failure.code === "key_not_set") return t.answerKeyNotSet;
  if (failure.code === "rate_limited") return t.rateLimited;
  return t.answerFailed;
}
