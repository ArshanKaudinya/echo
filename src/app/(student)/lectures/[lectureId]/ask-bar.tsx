import type { LineRef } from "@/contracts/lines";
import { Button } from "@/components/ui/button";
import { useMessages } from "@/i18n/i18n-provider";
import { AskForm } from "./ask-form";
import { ContextChip } from "./context-chip";
import { QuickAskChips } from "./quick-ask-chips";

type AskHandler = (text: string, heardText: string) => void;

/** The phone and tablet ask bar under the player; the caller hides it from `lg` up, where the doubts panel takes over. */
export function AskBar({
  classId,
  contextLine,
  onClearContext,
  onAsk,
  classDoubtCount,
  onOpenClassDoubts,
}: {
  classId: string;
  contextLine: LineRef | null;
  onClearContext: () => void;
  onAsk: AskHandler;
  classDoubtCount: number;
  onOpenClassDoubts: () => void;
}) {
  const t = useMessages().ask;
  return (
    <div className="flex shrink-0 flex-col gap-2 bg-surface px-3 pb-3.5">
      {contextLine ? (
        <AskContextRow contextLine={contextLine} onClearContext={onClearContext} onAsk={onAsk} />
      ) : (
        classDoubtCount > 0 && (
          <Button variant="quiet" size={36} shape="pill" className="self-start" onClick={onOpenClassDoubts}>
            {t.classDoubts(classDoubtCount)}
          </Button>
        )
      )}
      <AskForm classId={classId} contextLine={contextLine} shape="bar" onAsk={onAsk} />
    </div>
  );
}

/** The context chip and quick asks; the desktop doubts panel footer shows the same row. */
export function AskContextRow({
  contextLine,
  onClearContext,
  onAsk,
}: {
  contextLine: LineRef;
  onClearContext: () => void;
  onAsk: AskHandler;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <ContextChip contextLine={contextLine} onClear={onClearContext} />
      <QuickAskChips onAsk={(text) => onAsk(text, "")} />
    </div>
  );
}
