"use client";

import { useRouter, useSelectedLayoutSegments } from "next/navigation";
import type { ClassSummary } from "@/contracts/classes";
import { Dropdown } from "@/components/ui/dropdown";
import { useMessages } from "@/i18n/i18n-provider";
import { classLabel } from "@/app/_shared/class-label";
import { classSwitchHref } from "./class-switch-href";

export type StudentClassOption = Pick<ClassSummary, "id" | "name" | "subject">;

/** Class ids are uuids, so this value never collides with a class. */
const JOIN_CLASS = "join";

export function ClassSwitcher({ classId, classes }: { classId: string; classes: readonly StudentClassOption[] }) {
  const { shell } = useMessages();
  const router = useRouter();
  const segments = useSelectedLayoutSegments();

  const options = [
    ...classes.map((option) => ({ value: option.id, label: classLabel(option) })),
    { value: JOIN_CLASS, label: shell.joinClass },
  ];

  return (
    <Dropdown
      label={shell.classPicker}
      options={options}
      value={classId}
      onChange={(value) => router.push(value === JOIN_CLASS ? "/join" : classSwitchHref(segments, value))}
      width="fixed"
      className="w-45 sm:w-57.5"
    />
  );
}
