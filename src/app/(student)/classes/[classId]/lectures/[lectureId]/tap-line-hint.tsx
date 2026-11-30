import { useState, useSyncExternalStore } from "react";
import { useMessages } from "@/i18n/i18n-provider";

const DISMISSED_KEY = "echo.tap-line-hint-dismissed";

const subscribeToNothing = () => () => {};

/** Storage can throw (private mode, blocked site data); the hint then shows on every visit until dismissed there. */
function readDismissed(): boolean {
  try {
    return localStorage.getItem(DISMISSED_KEY) === "1";
  } catch {
    return false;
  }
}

function rememberDismissed(): void {
  try {
    localStorage.setItem(DISMISSED_KEY, "1");
  } catch {
    return;
  }
}

/** The server can't read storage, so the hint first shows after hydration. */
const serverDismissed = () => true;

/** Whether the first-open hint shows; the Got it button and the student's first line tap both dismiss it for good. */
export function useTapLineHint(): { shown: boolean; dismiss: () => void } {
  const dismissedBefore = useSyncExternalStore(subscribeToNothing, readDismissed, serverDismissed);
  const [dismissedNow, setDismissedNow] = useState(false);
  return {
    shown: !dismissedBefore && !dismissedNow,
    dismiss: () => {
      if (dismissedBefore || dismissedNow) return;
      setDismissedNow(true);
      rememberDismissed();
    },
  };
}

/** A phone-only hint above the first line; it sits in the flow, so no line is ever hidden under it. */
export function TapLineHint({ onDismiss }: { onDismiss: () => void }) {
  const t = useMessages().transcript;
  return (
    <div className="mx-3 mt-2 flex items-center gap-3 rounded-control bg-ink py-1.5 pr-1.5 pl-4 text-canvas sm:hidden">
      <p className="min-w-0 flex-1 text-14 leading-5 font-medium">{t.tapLineHint}</p>
      <button
        type="button"
        onClick={onDismiss}
        className="h-11 shrink-0 rounded-small px-3 text-14 font-semibold text-canvas hover:bg-ink-hover focus-visible:outline-canvas focus-visible:-outline-offset-3"
      >
        {t.tapLineHintDismiss}
      </button>
    </div>
  );
}
