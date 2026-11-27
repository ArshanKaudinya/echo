import type { ReactNode } from "react";

export function KeyNotSetNotice({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div role="status" className="rounded-2xl border border-danger/40 bg-accent-soft px-4 py-3">
      <p className="font-semibold text-danger">{title}</p>
      <p className="text-sm text-ink-soft">{children}</p>
    </div>
  );
}
