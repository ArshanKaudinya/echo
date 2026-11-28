"use client";

import Link from "next/link";
import { RouteMessage } from "@/components/route-message";
import { buttonClass } from "@/components/ui/button";
import { useMessages } from "@/i18n/i18n-provider";

export default function ClassNotFound() {
  const { shell } = useMessages();
  return (
    <RouteMessage title={shell.classNotFoundTitle} body={shell.classNotFoundBody}>
      <Link href="/classes" className={buttonClass({ variant: "primary", size: 48 })}>
        {shell.backToClasses}
      </Link>
    </RouteMessage>
  );
}
