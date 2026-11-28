"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { classesScreenOf, type ClassesScreen } from "./classes-screen";

/**
 * `/classes/loading.tsx` also covers entering a class, while the class layout reads its data,
 * so it shows the skeleton of the screen being opened. The skeletons are rendered on the server and passed in.
 */
export function ClassesScreenSkeleton({ skeletons }: { skeletons: Record<ClassesScreen, ReactNode> }) {
  return skeletons[classesScreenOf(usePathname())];
}
