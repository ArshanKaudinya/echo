"use client";

import { useEffect } from "react";
import { primaryButton } from "@/components/styles";

export default function ErrorScreen({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-4 px-4 py-10 text-center">
      <h1 className="font-serif text-3xl font-semibold">Something went wrong</h1>
      <p className="text-ink-soft">Echo hit a problem loading this screen.</p>
      <button type="button" onClick={retry} className={primaryButton}>
        Try again
      </button>
    </main>
  );
}
