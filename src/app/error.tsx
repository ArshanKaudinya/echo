"use client";

import { useEffect } from "react";
import { useMessages } from "@/i18n/i18n-provider";
import { Button } from "@/components/ui/button";

export default function ErrorScreen({ error, retry }: { error: unknown; retry: () => void }) {
  const { shell } = useMessages();

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-100 flex-col items-center justify-center gap-3 px-4 py-10 text-center">
      <h1 className="font-serif text-24 font-semibold">{shell.errorTitle}</h1>
      <p className="text-16 leading-normal text-ink-soft">{shell.errorBody}</p>
      <Button variant="primary" size={48} onClick={retry} className="mt-3">
        {shell.retry}
      </Button>
    </main>
  );
}
