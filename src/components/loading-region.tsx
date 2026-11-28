"use client";

import type { ReactNode } from "react";
import { useMessages } from "@/i18n/i18n-provider";
import { SkeletonRegion } from "./ui/skeleton";

/** A loading screen's busy region, labelled in the viewer's language. `className` is for layout only. */
export function LoadingRegion({ className, children }: { className?: string; children: ReactNode }) {
  const { shell } = useMessages();
  return (
    <SkeletonRegion label={shell.loading} className={className}>
      {children}
    </SkeletonRegion>
  );
}
