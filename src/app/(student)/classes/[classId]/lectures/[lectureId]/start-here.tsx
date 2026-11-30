import { useId } from "react";
import { formatClock } from "@/app/_shared/format";
import { Button } from "@/components/ui/button";
import { SectionLabel } from "@/components/ui/section-label";
import { useMessages } from "@/i18n/i18n-provider";
import {
  keyMomentClip,
  type MomentClip,
  type StartHereMoment,
} from "@/contracts/moments";

type StartHereProps = {
  moments: readonly StartHereMoment[];
  hasPractice: boolean;
  onPlayClip: (clip: MomentClip) => void;
  onOpenPractice: () => void;
};

/** The teacher's key moments as short clips, and the practice question; nothing when the lecture has neither. */
export function StartHere({
  moments,
  hasPractice,
  onPlayClip,
  onOpenPractice,
}: StartHereProps) {
  const t = useMessages().moments;
  const headingId = useId();
  if (moments.length === 0 && !hasPractice) return null;

  return (
    <section
      aria-labelledby={headingId}
      className="flex shrink-0 items-center gap-3 overflow-x-auto border-b border-paper-edge bg-surface px-4 py-1.5 [scrollbar-width:none] sm:bg-paper lg:pl-23"
    >
      <SectionLabel level={2} id={headingId} className="shrink-0">
        {t.startHere}
      </SectionLabel>
      <ul className="flex gap-2">
        {moments.map((moment) => {
          const clip = keyMomentClip(moment, moments);
          const clock = formatClock(moment.atMs);
          return (
            <li key={moment.id} className="flex">
              <Button
                variant="quiet"
                size={32}
                shape="pill"
                aria-label={t.playMoment(moment.title, clock)}
                onClick={() => onPlayClip(clip)}
              >
                {moment.title}
                <span className="-ml-1 font-mono text-12 font-medium text-ink-soft">
                  · {clock}
                </span>
              </Button>
            </li>
          );
        })}
        {hasPractice && (
          <li className="flex">
            <Button
              variant="outline"
              size={32}
              shape="pill"
              onClick={onOpenPractice}
            >
              {t.tryThisYourself}
            </Button>
          </li>
        )}
      </ul>
    </section>
  );
}
