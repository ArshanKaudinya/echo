"use client";

import { useRouter, useSelectedLayoutSegments } from "next/navigation";
import type { ClassSummary } from "@/contracts/classes";
import { useMessages } from "@/i18n/i18n-provider";
import { SignOutButton } from "@/components/sign-out-button";
import { Dropdown } from "@/components/ui/dropdown";
import { TopTabs } from "@/components/ui/nav-tabs";
import { teacherTabs } from "./teacher-tabs";

export type TeacherClass = Pick<ClassSummary, "id" | "name" | "subject">;

const NEW_CLASS = "new";

type TeacherHeaderProps = { teacherName: string; classId: string; classes: TeacherClass[] };

/** The wide header from `sm`; below it a narrow header plus a class picker bar. All of it hides while recording. */
export function TeacherHeader({ teacherName, classId, classes }: TeacherHeaderProps) {
  const { shell } = useMessages();
  const segments = useSelectedLayoutSegments();
  const router = useRouter();

  const classOptions = [
    ...classes.map((option) => ({
      value: option.id,
      label: option.subject ? `${option.name} · ${option.subject}` : option.name,
    })),
    { value: NEW_CLASS, label: shell.newClass },
  ];

  function pickClass(value: string) {
    router.push(value === NEW_CLASS ? "/teach/new" : `/teach/${value}`);
  }

  return (
    <>
      <header className="hidden min-h-15 shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-line bg-surface px-5 sm:flex sm:in-data-recording:hidden">
        <div className="flex min-w-0 items-center gap-3">
          <p className="truncate font-serif text-20 font-semibold">{teacherName}</p>
          <Dropdown
            label={shell.classPicker}
            options={classOptions}
            value={classId}
            onChange={pickClass}
            width="fixed"
            className="w-57.5"
          />
        </div>
        <div className="flex h-15 items-center gap-5">
          <TopTabs label={shell.navLabel} gap="teacher" items={teacherTabs(classId, segments, shell)} />
          <SignOutButton role="teacher" />
        </div>
      </header>
      <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-line bg-surface pr-3 pl-4.5 sm:hidden in-data-recording:hidden">
        <p className="truncate font-serif text-21 font-semibold">{teacherName}</p>
        <SignOutButton role="teacher" />
      </header>
      <div className="shrink-0 px-4 pt-3 sm:hidden in-data-recording:hidden">
        <Dropdown label={shell.classPicker} options={classOptions} value={classId} onChange={pickClass} />
      </div>
    </>
  );
}
