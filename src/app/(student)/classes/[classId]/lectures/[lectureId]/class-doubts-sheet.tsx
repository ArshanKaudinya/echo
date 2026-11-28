import { useId } from "react";
import type { ClassDoubt } from "@/contracts/student";
import { Sheet } from "@/components/ui/sheet";
import { useMessages } from "@/i18n/i18n-provider";
import { ClassDoubtRow } from "./class-doubt-row";

type ClassDoubtsSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  classDoubts: ClassDoubt[];
  onSelect: (doubtId: string) => void;
};

export function ClassDoubtsSheet({ open, onOpenChange, classDoubts, onSelect }: ClassDoubtsSheetProps) {
  const { doubts } = useMessages();
  const titleId = useId();

  return (
    <Sheet open={open} onOpenChange={onOpenChange} labelledBy={titleId} maxHeight="80vh" closeLabel={doubts.close}>
      <div className="flex flex-col px-5 pt-1.5 pb-6">
        <h2 id={titleId} className="pb-1 font-serif text-20 font-semibold">
          {doubts.classDoubtsTitle}
        </h2>
        <p className="pb-2.5 text-14 leading-5 text-ink-soft">{doubts.voteNote}</p>
        <ul>
          {classDoubts.map((doubt) => (
            <ClassDoubtRow key={doubt.id} doubt={doubt} onOpen={() => onSelect(doubt.id)} />
          ))}
        </ul>
      </div>
    </Sheet>
  );
}
