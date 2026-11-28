"use client";

import { Button, type ButtonSize } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { useMessages } from "@/i18n/i18n-provider";

export function CopyCodeButton({ code, size = 36 }: { code: string; size?: ButtonSize }) {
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
    <Button variant="quiet" size={size} onClick={copy}>
      {t.copyCode}
    </Button>
  );
}
