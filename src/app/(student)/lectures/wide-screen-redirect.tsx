"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Laptops land on a lecture, as in the design; phones stay on the list. Matches Tailwind's `sm` breakpoint. */
export function WideScreenRedirect({ href }: { href: string }) {
  const router = useRouter();

  useEffect(() => {
    if (window.matchMedia("(min-width: 40rem)").matches) router.replace(href);
  }, [router, href]);

  return null;
}
