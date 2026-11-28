"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { HOME_LANGUAGES, HOME_LANGUAGE_NAMES, type HomeLanguage } from "@/contracts/enums";
import { UpdateProfileResponse } from "@/contracts/session";
import { secondaryButton } from "@/components/styles";
import { callApi, jsonRequest } from "@/app/call-api";

type Choice = HomeLanguage | null;

const CHOICES: readonly Choice[] = [...HOME_LANGUAGES, null];

function choiceLabel(choice: Choice): string {
  return choice ? HOME_LANGUAGE_NAMES[choice] : "English only";
}

function listeningConfirmation(choice: Choice): string {
  return choice ? `Echo now listens for English and ${HOME_LANGUAGE_NAMES[choice]}.` : "Echo now listens for English only.";
}

export function HomeLanguagePicker({ homeLanguage }: { homeLanguage: HomeLanguage | null }) {
  const router = useRouter();
  const panelRef = useRef<HTMLDetailsElement>(null);
  const [isPending, startTransition] = useTransition();
  const [notice, setNotice] = useState<{ kind: "saved" | "failed"; message: string } | null>(null);

  function choose(choice: Choice) {
    startTransition(async () => {
      setNotice(null);
      const saved = await callApi("/api/me", jsonRequest("PATCH", { homeLanguage: choice }), UpdateProfileResponse);
      if (!saved.ok) {
        setNotice({ kind: "failed", message: saved.failure.message });
        return;
      }
      if (panelRef.current) panelRef.current.open = false;
      setNotice({ kind: "saved", message: listeningConfirmation(saved.data.profile.homeLanguage) });
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col items-end gap-2">
      <details ref={panelRef} className="relative">
        <summary className={`${secondaryButton} min-h-11 cursor-pointer list-none text-sm [&::-webkit-details-marker]:hidden`}>
          {homeLanguage ? `English + ${HOME_LANGUAGE_NAMES[homeLanguage]}` : "+ Home language"}
        </summary>
        <div className="absolute right-0 z-20 mt-2 w-60 space-y-3 rounded-2xl border border-line bg-paper-raised p-3 shadow-lg">
          <p className="text-sm text-ink-soft">Echo listens for English and one home language.</p>
          <ul className="grid grid-cols-2 gap-2">
            {CHOICES.map((choice) => (
              <li key={choice ?? "english"} className={choice === null ? "col-span-2" : undefined}>
                <button
                  type="button"
                  disabled={isPending}
                  aria-pressed={choice === homeLanguage}
                  onClick={() => choose(choice)}
                  className={`${secondaryButton} min-h-11 w-full px-2 text-sm aria-pressed:border-accent aria-pressed:text-accent`}
                >
                  {choiceLabel(choice)}
                </button>
              </li>
            ))}
          </ul>
          {notice?.kind === "failed" && (
            <p role="alert" className="text-sm text-danger">
              {notice.message}
            </p>
          )}
        </div>
      </details>
      {notice?.kind === "saved" && (
        <p role="status" className="text-sm text-ink-soft">
          {notice.message}
        </p>
      )}
    </div>
  );
}
