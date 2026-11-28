"use client";

import { useRouter } from "next/navigation";
import { startTransition, useOptimistic, useState } from "react";
import { callApi, jsonRequest } from "@/app/call-api";
import type { AnswerLanguage, AppLanguage } from "@/contracts/enums";
import { PreferencesResponse, type Preferences } from "@/contracts/session";
import { Card } from "@/components/ui/card";
import { SectionLabel } from "@/components/ui/section-label";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { TextSizePicker } from "@/components/ui/text-size-picker";
import { useMessages } from "@/i18n/i18n-provider";

/** Saves each change at once; the refresh re-renders the whole app, so a new app language applies everywhere. */
export function PreferenceControls({ preferences }: { preferences: Preferences }) {
  const { settings } = useMessages();
  const router = useRouter();
  const [shown, showChange] = useOptimistic(preferences, (current, change: Partial<Preferences>) => ({
    ...current,
    ...change,
  }));
  const [saveFailed, setSaveFailed] = useState(false);

  function save(change: Partial<Preferences>) {
    setSaveFailed(false);
    startTransition(async () => {
      showChange(change);
      const result = await callApi("/api/me/preferences", jsonRequest("PATCH", change), PreferencesResponse);
      if (result.ok) startTransition(() => router.refresh());
      else setSaveFailed(true);
    });
  }

  return (
    <>
      <section className="flex flex-col gap-2">
        <SectionLabel level={2} size={12} className="px-1">
          {settings.language}
        </SectionLabel>
        <Card padding={16} className="flex flex-col gap-4">
          <SegmentedControl<AppLanguage>
            legend={settings.appLanguage}
            name="app-language"
            layout="fill"
            options={[
              { value: "en", label: settings.appLanguageEnglish },
              { value: "hi", label: settings.appLanguageHindi, lang: "hi" },
            ]}
            value={shown.appLanguage}
            onChange={(appLanguage) => save({ appLanguage })}
          />
          <SegmentedControl<AnswerLanguage>
            legend={settings.answerLanguage}
            name="answer-language"
            layout="fill"
            options={[
              { value: "en", label: settings.answerLanguageEnglish },
              { value: "hinglish", label: settings.answerLanguageHinglish },
              { value: "hi", label: settings.answerLanguageHindi, lang: "hi" },
            ]}
            value={shown.answerLanguage}
            onChange={(answerLanguage) => save({ answerLanguage })}
          />
        </Card>
      </section>
      <section className="flex flex-col gap-2">
        <SectionLabel level={2} size={12} className="px-1">
          {settings.reading}
        </SectionLabel>
        <Card padding={0}>
          <div className="px-4 py-3.5">
            <TextSizePicker
              legend={settings.textSize}
              optionLabels={{ S: settings.textSizeSmall, M: settings.textSizeMedium, L: settings.textSizeLarge }}
              value={shown.textSize}
              onChange={(textSize) => save({ textSize })}
            />
          </div>
        </Card>
      </section>
      {saveFailed && (
        <p role="alert" className="px-1 text-14 text-danger">
          {settings.saveFailed}
        </p>
      )}
    </>
  );
}
