import { Button } from "@/components/ui/button";
import { useMessages } from "@/i18n/i18n-provider";

type ReplayActionsProps = {
  /** A clip is playing or stopped at its end. */
  inClip: boolean;
  onKeepListening: () => void;
  /** The doubt sheet was closed to hear its line, and its doubt is still open. */
  answerAway: boolean;
  onBackToAnswer: () => void;
  onCloseAnswer: () => void;
};

/** Floats just above the player, so showing it moves nothing: carry on past a clip, or go back to the answer it came from. */
export function ReplayActions({ inClip, onKeepListening, answerAway, onBackToAnswer, onCloseAnswer }: ReplayActionsProps) {
  const { player, doubts } = useMessages();
  if (!inClip && !answerAway) return null;

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-full flex items-end justify-between gap-2 px-4 pb-2">
      {inClip ? (
        <Button variant="primary" size={36} shape="pill" className="pointer-events-auto" onClick={onKeepListening}>
          {player.keepListening}
        </Button>
      ) : (
        <span />
      )}
      {answerAway && (
        <div className="pointer-events-auto flex items-center rounded-pill border border-control-edge bg-surface shadow-toast">
          <button type="button" onClick={onBackToAnswer} className="h-11 rounded-l-pill pr-2 pl-4 text-14 font-semibold">
            {doubts.backToAnswer}
          </button>
          <button
            type="button"
            aria-label={doubts.closeAnswer}
            onClick={onCloseAnswer}
            className="grid size-11 place-items-center rounded-r-pill text-14 text-ink-soft"
          >
            <span aria-hidden="true">✕</span>
          </button>
        </div>
      )}
    </div>
  );
}
