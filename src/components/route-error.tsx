"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useMessages } from "@/i18n/i18n-provider";
import { Button, buttonClass } from "./ui/button";
import { RouteMessage } from "./route-message";

/** The body of an `error.tsx` that renders inside the app's chrome: retry, or go home. */
export function RouteError({ error, retry, homeHref }: { error: unknown; retry: () => void; homeHref: string }) {
  const { shell } = useMessages();

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <RouteMessage title={shell.errorTitle} body={shell.errorBody}>
      <Button variant="primary" size={48} onClick={retry}>
        {shell.retry}
      </Button>
      <Link href={homeHref} className={buttonClass({ variant: "quiet", size: 48 })}>
        {shell.backToClasses}
      </Link>
    </RouteMessage>
  );
}
