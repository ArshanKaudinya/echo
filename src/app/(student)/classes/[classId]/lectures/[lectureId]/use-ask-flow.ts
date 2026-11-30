import { useRouter } from "next/navigation";
import { startTransition, useRef, useState } from "react";
import { callApi, isOffline, jsonPost, type ApiFailure } from "@/app/call-api";
import type { LineRef } from "@/contracts/lines";
import { MyQuestionResponse, type AskAboutLectureRequest, type MyQuestion } from "@/contracts/student";
import { useMessages } from "@/i18n/i18n-provider";
import type { Messages } from "@/i18n/messages";

/** An answer that arrives sooner never shows the loader, so a quick answer doesn't flash it. */
const LOADER_DELAY_MS = 300;

export type ActiveAsk =
  | { status: "loading"; text: string; contextLine: LineRef | null }
  | { status: "answered"; question: MyQuestion }
  | { status: "failed"; text: string; contextLine: LineRef | null; heardText: string; message: string };

/** One question as sent; a retry resends it unchanged, so the server can recognise a question it already saved. */
type Submission = {
  requestId: string;
  text: string;
  contextLine: LineRef | null;
  heardText: string;
  followUpOf: string | null;
};

/** `followUpOf`: the student's own question this one asks to explain more simply. */
export type AskOptions = { heardText?: string; followUpOf?: string | null };

/** `onShow` runs when there is something new to show: the loader, the answer or the failure. */
export function useAskFlow({ lectureId, onShow }: { lectureId: string; onShow: () => void }) {
  const router = useRouter();
  const t = useMessages().ask;
  const [active, setActive] = useState<ActiveAsk | null>(null);
  const [answerPending, setAnswerPending] = useState(false);
  const inFlight = useRef(false);
  const failedSubmission = useRef<Submission | null>(null);

  async function submit(submission: Submission): Promise<void> {
    const { requestId, text, contextLine, heardText, followUpOf } = submission;
    inFlight.current = true;
    failedSubmission.current = null;
    setAnswerPending(true);
    const loader = setTimeout(() => {
      setActive({ status: "loading", text, contextLine });
      onShow();
    }, LOADER_DELAY_MS);

    const request: AskAboutLectureRequest = {
      requestId,
      heardText,
      text,
      contextLineId: contextLine?.id ?? null,
      followUpOf,
    };
    const result = await callApi(`/api/lectures/${lectureId}/questions`, jsonPost(request), MyQuestionResponse);
    clearTimeout(loader);
    inFlight.current = false;
    setAnswerPending(false);

    if (result.ok) {
      setActive({ status: "answered", question: result.data.question });
      startTransition(() => router.refresh());
    } else {
      failedSubmission.current = submission;
      setActive({ status: "failed", text, contextLine, heardText, message: failureMessage(result.failure, t) });
    }
    onShow();
  }

  /** Ignored while another question is being answered. */
  async function ask(
    text: string,
    contextLine: LineRef | null,
    { heardText = "", followUpOf = null }: AskOptions = {},
  ): Promise<void> {
    const question = text.trim();
    if (!question || inFlight.current) return;
    await submit({ requestId: crypto.randomUUID(), text: question, contextLine, heardText, followUpOf });
  }

  function retry() {
    const submission = failedSubmission.current;
    if (!submission || inFlight.current) return;
    void submit(submission);
  }

  return { active, answerPending, ask, retry };
}

function failureMessage(failure: ApiFailure, t: Messages["ask"]): string {
  if (isOffline(failure)) return t.offline;
  if (failure.code === "key_not_set") return t.answerKeyNotSet;
  if (failure.code === "rate_limited") return t.rateLimited;
  return t.answerFailed;
}
