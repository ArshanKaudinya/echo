"use client";

import { useEffect } from "react";

export function ScrollToLine({ elementId }: { elementId: string }) {
  useEffect(() => {
    document.getElementById(elementId)?.scrollIntoView({ block: "center" });
  }, [elementId]);
  return null;
}
