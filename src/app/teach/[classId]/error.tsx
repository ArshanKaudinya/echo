"use client";

import { RouteError } from "@/components/route-error";

export default function TeacherClassError({ error, retry }: { error: unknown; retry: () => void }) {
  return <RouteError error={error} retry={retry} homeHref="/teach" />;
}
