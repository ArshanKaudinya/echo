import { useId } from "react";
import type { LineRef } from "@/contracts/lines";
import type { MyQuestion } from "@/contracts/student";
import { Sheet } from "@/components/ui/sheet";
import { useMessages } from "@/i18n/i18n-provider";
import { DoubtCard } from "./doubt-card";
import type { DoubtSubject } from "./doubt-subject";

type DoubtSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  subject: DoubtSubject | null;
  teacherName: string;
  onHear: (line: LineRef) => void;
  onOutcome: (question: MyQuestion) => void;
  onRetry: () => void;
};

export function DoubtSheet({ open, onOpenChange, subject, teacherName, onHear, onOutcome, onRetry }: DoubtSheetProps) {
  const { doubts } = useMessages();
  const titleId = useId();

  return (
    <Sheet open={open} onOpenChange={onOpenChange} labelledBy={titleId} maxHeight="86vh" closeLabel={doubts.close}>
      {subject && (
        <DoubtCard
          subject={subject}
          variant="sheet"
          titleId={titleId}
          teacherName={teacherName}
          onHear={onHear}
          onClose={() => onOpenChange(false)}
          onOutcome={onOutcome}
          onRetry={onRetry}
        />
      )}
    </Sheet>
  );
}
