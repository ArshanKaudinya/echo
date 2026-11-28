"use client";

import { useRouter, useSelectedLayoutSegments } from "next/navigation";
import { createContext, useContext, type ReactNode } from "react";
import type { ClassSummary } from "@/contracts/classes";
import { Dropdown } from "@/components/ui/dropdown";
import { useMessages } from "@/i18n/i18n-provider";
import { classSectionHref } from "./class-section-href";

export type TeacherClass = Pick<ClassSummary, "id" | "name" | "subject">;

type ClassChoice = { classId: string; classes: TeacherClass[] };

const NEW_CLASS = "new";

const ClassChoiceContext = createContext<ClassChoice | null>(null);

export function ClassChoiceProvider({ classId, classes, children }: ClassChoice & { children: ReactNode }) {
  return <ClassChoiceContext value={{ classId, classes }}>{children}</ClassChoiceContext>;
}

/** Must render in the `[classId]` layout: switching keeps the section read from the segments below it. */
export function ClassPicker({ width, className }: { width?: "full" | "fixed"; className?: string }) {
  const choice = useContext(ClassChoiceContext);
  if (!choice) throw new Error("ClassPicker must be inside ClassChoiceProvider.");
  const { classId, classes } = choice;
  const { shell } = useMessages();
  const router = useRouter();
  const segments = useSelectedLayoutSegments();

  const options = [
    ...classes.map((option) => ({
      value: option.id,
      label: option.subject ? `${option.name} · ${option.subject}` : option.name,
    })),
    { value: NEW_CLASS, label: shell.newClass },
  ];

  return (
    <Dropdown
      label={shell.classPicker}
      options={options}
      value={classId}
      onChange={(value) => router.push(value === NEW_CLASS ? "/teach/new" : classSectionHref(value, segments))}
      width={width}
      className={className}
    />
  );
}
