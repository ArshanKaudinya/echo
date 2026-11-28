"use client";

import { usePathname } from "next/navigation";
import { createContext, use, useState, type ReactNode } from "react";

const InAppHistoryContext = createContext(false);

/** Mounted once in the student layout, so it outlives page changes and knows whether the student has moved since landing. */
export function InAppHistoryProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [landingPathname] = useState(pathname);
  const [hasMoved, setHasMoved] = useState(false);
  if (!hasMoved && pathname !== landingPathname) setHasMoved(true);

  return <InAppHistoryContext value={hasMoved}>{children}</InAppHistoryContext>;
}

/** True once the student has opened another student page in this tab, so going back stays inside Echo. */
export function useHasInAppHistory(): boolean {
  return use(InAppHistoryContext);
}
