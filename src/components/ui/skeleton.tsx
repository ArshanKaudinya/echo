import type { ReactNode } from "react";
import { cx } from "./cx";

export type SkeletonShape = "text" | "control" | "round";

const shapeClass: Record<SkeletonShape, string> = {
  text: "rounded-tiny",
  control: "rounded-control",
  round: "rounded-pill",
};

/** A pulsing placeholder for content that is still loading. `className` sets its size and placement only. */
export function Skeleton({ shape = "text", className }: { shape?: SkeletonShape; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cx("block shrink-0 bg-progress-track motion-safe:animate-pulse", shapeClass[shape], className)}
    />
  );
}

/** Marks its area busy and gives assistive technology one label in place of the placeholders. `className` is for layout only. */
export function SkeletonRegion({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <div aria-busy="true" className={className}>
      <p className="sr-only">{label}</p>
      {children}
    </div>
  );
}
