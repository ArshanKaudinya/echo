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

/** The server can't read storage, so it renders nothing and the hint appears after hydration, over the transcript. */
const serverDismissed = () => true;

/** A phone-only first-open hint that floats over the top of the transcript, so showing or dismissing it shifts nothing. */
export function TapLineHint() {
  const t = useMessages().transcript;
  const dismissedBefore = useSyncExternalStore(subscribeToNothing, readDismissed, serverDismissed);
  const [dismissedNow, setDismissedNow] = useState(false);
  if (dismissedBefore || dismissedNow) return null;

  function dismiss() {
    setDismissedNow(true);
    rememberDismissed();
  }

  return (
    <div className="absolute inset-x-3 top-2 flex items-center gap-3 rounded-control bg-ink py-1.5 pr-1.5 pl-4 text-canvas shadow-toast sm:hidden">
      <p className="min-w-0 flex-1 text-14 leading-5 font-medium">{t.tapLineHint}</p>
      <button
        type="button"
        onClick={dismiss}
        className="h-11 shrink-0 rounded-small px-3 text-14 font-semibold text-canvas hover:bg-ink-hover focus-visible:outline-canvas focus-visible:-outline-offset-3"
      >
        {t.tapLineHintDismiss}
      </button>
    </div>
  );
}
