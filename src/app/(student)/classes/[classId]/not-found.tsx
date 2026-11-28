"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { RouteMessage } from "@/components/route-message";
import { buttonClass } from "@/components/ui/button";
import { useMessages } from "@/i18n/i18n-provider";

export default function LectureNotFound() {
  const { shell } = useMessages();
  const { classId } = useParams<{ classId: string }>();
  return (
    <RouteMessage title={shell.lectureNotFoundTitle} body={shell.lectureNotFoundBody}>
      <Link href={`/classes/${classId}`} className={buttonClass({ variant: "primary", size: 48 })}>
        {shell.backToClass}
      </Link>
    </RouteMessage>
  );
}
