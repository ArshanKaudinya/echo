import { useEffect, useId, useState } from "react";
import type { TextSize } from "@/contracts/enums";
import type { MyQuestion } from "@/contracts/student";
import { Sheet } from "@/components/ui/sheet";
import { useMessages } from "@/i18n/i18n-provider";
import { DoubtCard } from "./doubt-card";
import type { DoubtActions, DoubtSubject } from "./doubt-subject";
import { ShareDoubtSheet } from "./share-doubt-sheet";

type DoubtSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  subject: DoubtSubject | null;
  teacherName: string;
  textSize: TextSize;
  actions: DoubtActions;
};

/** Opens on the doubt's heading, so a screen reader starts with the question, not the first button. */
export function DoubtSheet({ open, onOpenChange, subject, teacherName, textSize, actions }: DoubtSheetProps) {
  const { doubts } = useMessages();
  const titleId = useId();
  const [sharing, setSharing] = useState<MyQuestion | null>(null);

  useEffect(() => {
    if (open) document.getElementById(titleId)?.focus();
  }, [open, titleId]);

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange} labelledBy={titleId} maxHeight="86vh" closeLabel={doubts.close}>
        {subject && (
          <DoubtCard
            subject={subject}
            variant="sheet"
            titleId={titleId}
            teacherName={teacherName}
            textSize={textSize}
            actions={actions}
            onClose={() => onOpenChange(false)}
            onAskClass={setSharing}
          />
        )}
      </Sheet>
      <ShareDoubtSheet
        question={sharing}
        teacherName={teacherName}
        onClose={() => setSharing(null)}
        onShared={actions.onOutcome}
        closeDoubtSheet={() => onOpenChange(false)}
      />
    </>
  );
}
