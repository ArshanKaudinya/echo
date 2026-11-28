"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { teachScreenOf, type TeachScreen } from "./teach-screen";

/**
 * `/teach/loading.tsx` also covers opening a class, while the class layout reads its data,
 * so it shows the skeleton of the screen being opened. The skeletons are rendered on the server and passed in.
 */
export function TeachScreenSkeleton({ skeletons }: { skeletons: Record<TeachScreen, ReactNode> }) {
  return skeletons[teachScreenOf(usePathname())];
}
