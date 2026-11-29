import { useRouter } from "next/navigation";
import { startTransition, useOptimistic } from "react";
import { callApi, jsonRequest } from "@/app/call-api";
import type { AnswerLanguage } from "@/contracts/enums";
import { PreferencesResponse, type UpdatePreferencesRequest } from "@/contracts/session";
import { Dropdown } from "@/components/ui/dropdown";
import { useToast } from "@/components/ui/toast";
import { useMessages } from "@/i18n/i18n-provider";

/** The language Echo answers in, changed where the student asks; the refresh carries it to the server-rendered parts. */
export function AnswerLanguageChip({ answerLanguage }: { answerLanguage: AnswerLanguage }) {
  const t = useMessages().ask;
  const router = useRouter();
  const showToast = useToast();
  const [shown, showChange] = useOptimistic(answerLanguage);

  function choose(next: AnswerLanguage) {
    startTransition(async () => {
      showChange(next);
      const change: UpdatePreferencesRequest = { answerLanguage: next };
      const result = await callApi("/api/me/preferences", jsonRequest("PATCH", change), PreferencesResponse);
      if (result.ok) startTransition(() => router.refresh());
      else showToast(t.answerLanguageNotSaved);
    });
  }

  return (
    <Dropdown<AnswerLanguage>
      label={t.answerLanguage}
      variant="chip"
      placement="above"
      width="fixed"
      className="w-28"
      options={[
        { value: "en", label: t.answerLanguageEnglish },
        { value: "hinglish", label: t.answerLanguageHinglish },
        { value: "hi", label: t.answerLanguageHindi },
      ]}
      value={shown}
      onChange={choose}
    />
  );
}
