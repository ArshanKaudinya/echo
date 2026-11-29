"use client";

import Link from "next/link";
import { useSelectedLayoutSegments } from "next/navigation";
import { buttonClass } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
import { useMessages } from "@/i18n/i18n-provider";

/** The teacher's main action, in the header of every class screen. Gone on the recorder itself. */
export function RecordLectureLink({ classId }: { classId: string }) {
  const { shell, teacher } = useMessages();
  const [section] = useSelectedLayoutSegments();
  if (section === "record") return null;

  return (
    <Link
      href={`/teach/${classId}/record`}
      className={cx(buttonClass({ variant: "primary", size: 44 }), "max-sm:px-3")}
    >
      <span aria-hidden="true" className="size-3 shrink-0 rounded-pill bg-record" />
      <span aria-hidden="true" className="sm:hidden">
        {shell.record}
      </span>
      <span className="max-sm:sr-only">{teacher.recordLecture}</span>
    </Link>
  );
}
