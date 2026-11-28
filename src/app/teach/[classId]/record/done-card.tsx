import Link from "next/link";
import { useEffect, useId, useRef } from "react";
import { Button, buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useMessages } from "@/i18n/i18n-provider";
import type { DoneOutcome } from "./recording-state";

type DoneCardProps = {
  outcome: DoneOutcome;
  classroomName: string;
  lectureHref: string;
  onRecordAnother: () => void;
};

export function DoneCard({ outcome, classroomName, lectureHref, onRecordAnother }: DoneCardProps) {
  const { record: copy } = useMessages();
  const titleId = useId();
  const titleRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => titleRef.current?.focus(), []);

  return (
    <Card padding={18} aria-labelledby={titleId} role="region" className="flex flex-col gap-3">
      <h2 id={titleId} ref={titleRef} tabIndex={-1} className="text-17 font-semibold">
        {outcome === "shared" ? copy.sharedTitle(classroomName) : copy.draftTitle}
      </h2>
      <p className="text-15 leading-normal text-ink-soft">{outcome === "shared" ? copy.sharedBody : copy.draftBody}</p>
      <div className="flex flex-wrap gap-2">
        <Link href={lectureHref} className={buttonClass({ variant: "primary", size: 44 })}>
          {copy.viewLecture}
        </Link>
        <Button variant="outline" size={44} onClick={onRecordAnother}>
          {copy.recordAnother}
        </Button>
      </div>
    </Card>
  );
}
