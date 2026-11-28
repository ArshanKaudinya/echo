import { Button } from "@/components/ui/button";
import { useMessages } from "@/i18n/i18n-provider";
type LineAction = "tap" | "play" | "ask";

/** Marks what a transcript button does; the transcript's one delegated click listener reads it. */
export function lineActionData(action: LineAction) {
  return { "data-line-action": action };
}

/** Shown under the focused line. "Play from here" sits on the notebook paper, unlike the white outline Button. */
export function LineActionRow({ askCount }: { askCount: number }) {
  const { transcript: t } = useMessages();
  return (
    <div className="grid min-h-(--line-height) grid-cols-[var(--margin)_minmax(0,720px)] items-center">
      <div className="col-start-2 flex flex-wrap items-center gap-2 py-1 pr-4 pl-3.5">
        {askCount > 0 && (
          <span className="mr-1 text-13 leading-normal font-medium whitespace-nowrap text-ink-soft">
            <span className="sm:hidden">{t.askedCount(askCount)}</span>
            <span className="hidden sm:inline">{t.classmatesAsked(askCount)}</span>
          </span>
        )}
        <button
          type="button"
          {...lineActionData("play")}
          className="relative inline-flex h-8 items-center rounded-pill border-strong border-ink bg-paper px-3 text-13 font-semibold whitespace-nowrap text-ink before:absolute before:inset-x-0 before:-inset-y-1.5 hover:bg-surface"
        >
          {t.playFromHere}
        </button>
        <Button variant="primary" size={32} shape="pill" {...lineActionData("ask")}>
          {t.askAboutThis}
        </Button>
      </div>
    </div>
  );
}
