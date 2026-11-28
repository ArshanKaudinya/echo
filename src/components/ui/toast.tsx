"use client";

import { createContext, use, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { TOAST_MS } from "@/contracts/enums";

type ShowToast = (message: string) => void;

const ToastContext = createContext<ShowToast | null>(null);

type Toast = { id: number; message: string };

/**
 * Sits `--toast-offset` above the viewport bottom, set on an ancestor of this provider; defaults to 76px on phones and
 * 24px from `sm:`. The visible toast is a manual popover, re-shown for each message so it lands in the top layer above
 * an open sheet; screen readers hear it through a separate status region that is always in the page.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const popover = popoverRef.current;
    if (popover && typeof popover.showPopover === "function") {
      if (popover.matches(":popover-open")) popover.hidePopover();
      if (toast) popover.showPopover();
    }
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  const show = useCallback<ShowToast>((message) => {
    setToast((current) => ({ id: (current?.id ?? 0) + 1, message }));
  }, []);

  return (
    <ToastContext value={show}>
      {children}
      <div role="status" className="sr-only">
        {toast?.message}
      </div>
      <div
        ref={popoverRef}
        popover="manual"
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-auto bottom-[var(--toast-offset,76px)] m-0 w-auto justify-center overflow-visible border-0 bg-transparent p-0 open:flex sm:bottom-[var(--toast-offset,24px)]"
      >
        {toast && (
          <p
            key={toast.id}
            className="max-w-[calc(100vw-2rem)] rounded-control bg-ink px-4.5 py-3 font-sans text-15 leading-5.25 font-medium text-canvas shadow-toast"
          >
            {toast.message}
          </p>
        )}
      </div>
    </ToastContext>
  );
}

/** Returns `show(message)`, which is stable across renders. */
export function useToast(): ShowToast {
  const show = use(ToastContext);
  if (!show) throw new Error("useToast must be used inside ToastProvider");
  return show;
}
