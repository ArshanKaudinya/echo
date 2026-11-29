import { Button } from "@/components/ui/button";
import { useMessages } from "@/i18n/i18n-provider";

/** One tap asks the chip's text about the current context line. */
export function QuickAskChips({ disabled, onAsk }: { disabled: boolean; onAsk: (text: string) => void }) {
  const t = useMessages().ask;
  return (
    <>
      {[t.explainSimply, t.giveExample].map((text) => (
        <Button key={text} variant="quiet" size={32} shape="pill" disabled={disabled} onClick={() => onAsk(text)}>
          {text}
        </Button>
      ))}
    </>
  );
}
