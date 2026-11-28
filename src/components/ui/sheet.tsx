"use client";

import { useEffect, useRef, type ReactNode, type SyntheticEvent } from "react";

export type SheetMaxHeight = "86vh" | "80vh";

type SheetName = { labelledBy: string; label?: never } | { label: string; labelledBy?: never };

type SheetProps = SheetName & {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  maxHeight: SheetMaxHeight;
  closeLabel: string;
  children: ReactNode;
};

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Bottom sheet on a native modal `<dialog>`: Escape, a scrim tap and ✕ ask the owner to close it. */
export function Sheet({ open, onOpenChange, labelledBy, label, maxHeight, closeLabel, children }: SheetProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog.showModal();
    const firstControl = contentRef.current?.querySelector<HTMLElement>(FOCUSABLE);
    (firstControl ?? dialog).focus();
    return () => {
      dialog.close();
      if (opener?.isConnected) opener.focus();
    };
  }, [open]);

  function handleCancel(event: SyntheticEvent<HTMLDialogElement>) {
    event.preventDefault();
    onOpenChange(false);
  }

  function handleScrimClick(event: SyntheticEvent<HTMLDialogElement>) {
    if (event.target === event.currentTarget) onOpenChange(false);
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={labelledBy}
      aria-label={label}
      tabIndex={-1}
      onCancel={handleCancel}
      onClick={handleScrimClick}
      style={{ maxHeight }}
      className="fixed inset-x-0 top-auto bottom-0 mx-auto mb-0 w-full max-w-160 overflow-y-auto overscroll-contain rounded-t-sheet outline-none bg-surface text-ink shadow-sheet transition-transform duration-200 ease-out backdrop:bg-scrim starting:open:translate-y-full motion-reduce:transition-none"
    >
      <div className="relative flex justify-center pt-2.5 pb-0.5">
        <span aria-hidden="true" className="h-1.25 w-10 rounded-bar bg-control-edge" />
      </div>
      <div ref={contentRef}>{children}</div>
      <button
        type="button"
        aria-label={closeLabel}
        onClick={() => onOpenChange(false)}
        className="absolute top-1 right-2 grid size-11 place-items-center rounded-row text-16 text-ink-soft"
      >
        <span aria-hidden="true">✕</span>
      </button>
    </dialog>
  );
}
