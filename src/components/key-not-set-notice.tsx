import type { ReactNode } from "react";

export function KeyNotSetNotice({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div role="status" className="rounded-menu border border-draft-edge bg-draft px-4 py-3.5">
      <p className="text-15 font-semibold text-ink">{title}</p>
      <p className="text-14 leading-normal text-ink-soft">{children}</p>
    </div>
  );
}
