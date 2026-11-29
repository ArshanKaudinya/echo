import { useId, useState } from "react";
import type { TextSize } from "@/contracts/enums";
import type { LineRef } from "@/contracts/lines";
import type { MyQuestion } from "@/contracts/student";
import { Sheet } from "@/components/ui/sheet";
import { useMessages } from "@/i18n/i18n-provider";
import { DoubtCard } from "./doubt-card";
import type { DoubtSubject } from "./doubt-subject";
import { ShareDoubtSheet } from "./share-doubt-sheet";

type DoubtSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  subject: DoubtSubject | null;
  teacherName: string;
  textSize: TextSize;
  onHear: (line: LineRef) => void;
  onOutcome: (question: MyQuestion) => void;
  onAskSimpler: (question: string, contextLine: LineRef | null) => void;
  onRetry: () => void;
};

export function DoubtSheet({
  open,
  onOpenChange,
  subject,
  teacherName,
  textSize,
  onHear,
  onOutcome,
  onAskSimpler,
  onRetry,
}: DoubtSheetProps) {
  const { doubts } = useMessages();
  const titleId = useId();
  const [sharing, setSharing] = useState<MyQuestion | null>(null);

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
            onHear={onHear}
            onClose={() => onOpenChange(false)}
            onOutcome={onOutcome}
            onAskSimpler={onAskSimpler}
            onAskClass={setSharing}
            onRetry={onRetry}
          />
        )}
      </Sheet>
      <ShareDoubtSheet
        question={sharing}
        teacherName={teacherName}
        onClose={() => setSharing(null)}
        onShared={onOutcome}
        closeDoubtSheet={() => onOpenChange(false)}
      />
    </>
  );
}
