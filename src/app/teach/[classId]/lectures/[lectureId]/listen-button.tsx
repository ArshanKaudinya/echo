import { Button } from "@/components/ui/button";
import { useMessages } from "@/i18n/i18n-provider";

/** Plays one clip of the lecture; while it plays, the same button stops it. */
export function ListenButton({ playing, onClick, label }: { playing: boolean; onClick: () => void; label: string }) {
  const copy = useMessages().teacherOverview;
  return (
    <Button variant="quiet" size={36} aria-label={playing ? copy.stopListening : label} onClick={onClick}>
      <span aria-hidden="true">{playing ? "■" : "▶"}</span>
      {playing ? copy.stop : copy.listen}
    </Button>
  );
}
