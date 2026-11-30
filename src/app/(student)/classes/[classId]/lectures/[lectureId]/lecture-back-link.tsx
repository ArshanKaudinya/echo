"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import type { MouseEvent } from "react";
import { useMessages } from "@/i18n/i18n-provider";
import { useHasInAppHistory } from "@/app/(student)/in-app-history";

/** The back button of the lecture below `lg`, where the lecture list is not beside it: back to the previous Echo page, or replace a directly opened lecture with its class. */
export function LectureBackLink() {
  const t = useMessages().lecture;
  const { classId } = useParams<{ classId: string }>();
  const router = useRouter();
  const hasInAppHistory = useHasInAppHistory();

  function goBack(event: MouseEvent<HTMLAnchorElement>) {
    if (!hasInAppHistory) return;
    event.preventDefault();
    router.back();
  }

  return (
    <Link
      href={`/classes/${classId}`}
      replace
      onClick={goBack}
      aria-label={t.back}
      className="grid size-tap shrink-0 place-items-center rounded-control text-22 text-ink no-underline hover:bg-track lg:hidden"
    >
      <span aria-hidden="true">←</span>
    </Link>
  );
}
