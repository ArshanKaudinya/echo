"use client";

import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { useMessages } from "@/i18n/i18n-provider";

export function CopyCodeButton({ code }: { code: string }) {
  const { teacher: t } = useMessages();
  const showToast = useToast();

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      showToast(t.codeCopied);
    } catch {
      showToast(t.copyFailed);
    }
  }

  return (
    <Button variant="quiet" size={36} onClick={copy}>
      {t.copyCode}
    </Button>
  );
}
