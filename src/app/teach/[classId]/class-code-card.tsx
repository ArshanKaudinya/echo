import { Card } from "@/components/ui/card";
import { SectionLabel } from "@/components/ui/section-label";
import type { Messages } from "@/i18n/messages";
import { CopyCodeButton } from "./copy-code-button";

export function ClassCodeCard({ code, t, className }: { code: string; t: Messages["teacher"]; className?: string }) {
  return (
    <Card padding={16} className={className}>
      <SectionLabel level={2}>{t.classCode}</SectionLabel>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <p className="font-mono text-20 font-semibold tracking-widest">{code}</p>
        <CopyCodeButton code={code} />
      </div>
      <p className="mt-1.5 text-13 leading-snug text-ink-soft">{t.classCodeHint}</p>
    </Card>
  );
}
