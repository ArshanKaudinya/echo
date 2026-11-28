"use client";

import { useEffect } from "react";

/** Scrolls to the linked line and moves focus there, so keyboard users continue from it. */
export function ScrollToLine({ elementId }: { elementId: string }) {
  useEffect(() => {
    const line = document.getElementById(elementId);
    line?.scrollIntoView({ block: "center" });
    line?.focus({ preventScroll: true });
  }, [elementId]);
  return null;
}
