import type { ReactNode } from "react";
import type { AnswerLanguage } from "@/contracts/enums";
import type { LineRef } from "@/contracts/lines";
import { Button } from "@/components/ui/button";
import { useMessages } from "@/i18n/i18n-provider";
import { AnswerLanguageChip } from "./answer-language-chip";
import { AskForm } from "./ask-form";
import { ContextChip } from "./context-chip";
import { QuickAskChips } from "./quick-ask-chips";

type AskHandler = (text: string, heardText: string) => void;

/** The ask bar under the player below 1280px; the caller hides it from `xl` up, where the doubts panel takes over. */
export function AskBar({
  classId,
  contextLine,
  onClearContext,
  onAsk,
  answerPending,
  answerLanguage,
  onListeningStart,
  classDoubtCount,
  onOpenClassDoubts,
}: {
  classId: string;
  contextLine: LineRef | null;
  onClearContext: () => void;
  onAsk: AskHandler;
  answerPending: boolean;
  answerLanguage: AnswerLanguage;
  onListeningStart: () => void;
  classDoubtCount: number;
  onOpenClassDoubts: () => void;
}) {
  const t = useMessages().ask;
  return (
    <div className="flex shrink-0 flex-col gap-2 bg-surface px-3 pb-3.5">
      <AskOptionsRow answerLanguage={answerLanguage}>
        {contextLine ? (
          <AskContextRow
            contextLine={contextLine}
            onClearContext={onClearContext}
            onAsk={onAsk}
            answerPending={answerPending}
          />
        ) : (
          classDoubtCount > 0 && (
            <Button variant="quiet" size={36} shape="pill" onClick={onOpenClassDoubts}>
              {t.classDoubts(classDoubtCount)}
            </Button>
          )
        )}
      </AskOptionsRow>
      <AskForm
        classId={classId}
        contextLine={contextLine}
        shape="bar"
        answerPending={answerPending}
        onAsk={onAsk}
        onListeningStart={onListeningStart}
      />
    </div>
  );
}

/** What sits above the ask field, ending with the answer-language chip; the desktop doubts panel footer shows the same row. */
export function AskOptionsRow({ answerLanguage, children }: { answerLanguage: AnswerLanguage; children: ReactNode }) {
  return (
    <div className="flex items-start gap-2">
      <div className="flex min-w-0 flex-1">{children}</div>
      <AnswerLanguageChip answerLanguage={answerLanguage} />
    </div>
  );
}

/** The context chip and quick asks; the quick asks can't send while another question is being answered. */
export function AskContextRow({
  contextLine,
  onClearContext,
  onAsk,
  answerPending,
}: {
  contextLine: LineRef;
  onClearContext: () => void;
  onAsk: AskHandler;
  answerPending: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <ContextChip contextLine={contextLine} onClear={onClearContext} />
      <QuickAskChips disabled={answerPending} onAsk={(text) => onAsk(text, "")} />
    </div>
  );
}
