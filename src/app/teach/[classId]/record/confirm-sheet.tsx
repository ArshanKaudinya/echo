import { useId, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { useMessages } from "@/i18n/i18n-provider";

type ConfirmSheetProps = {
  open: boolean;
  title: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  children: ReactNode;
};

export function ConfirmSheet({ open, title, confirmLabel, cancelLabel, onConfirm, onCancel, children }: ConfirmSheetProps) {
  const { record: copy } = useMessages();
  const titleId = useId();

  return (
    <Sheet open={open} onOpenChange={(next) => !next && onCancel()} labelledBy={titleId} maxHeight="80vh" closeLabel={copy.close}>
      <div className="flex flex-col gap-4 px-5 pt-2 pb-6">
        <h2 id={titleId} className="font-serif text-20 font-semibold">
          {title}
        </h2>
        <div className="flex flex-col gap-2 text-15 leading-normal text-ink-soft">{children}</div>
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" size={48} onClick={onConfirm}>
            {confirmLabel}
          </Button>
          <Button variant="outline" size={48} onClick={onCancel}>
            {cancelLabel}
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
