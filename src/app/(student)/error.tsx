"use client";

import { RouteError } from "@/components/route-error";

export default function StudentError({ error, retry }: { error: unknown; retry: () => void }) {
  return <RouteError error={error} retry={retry} homeHref="/classes" />;
}
