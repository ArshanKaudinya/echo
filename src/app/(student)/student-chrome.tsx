"use client";

import { useSelectedLayoutSegments } from "next/navigation";
import type { ReactNode } from "react";
import { useMessages } from "@/i18n/i18n-provider";
import { cx } from "@/components/ui/cx";
import { BottomNav, TopTabs, type NavTab } from "@/components/ui/nav-tabs";
import { ToastProvider } from "@/components/ui/toast";

type StudentChromeProps = {
  studentName: string;
  classLabel: string;
  shortClassLabel: string;
  defaultLectureId: string | null;
  children: ReactNode;
};

/**
 * Top nav from `sm`; below it a mobile header and bottom nav, both dropped inside an open lecture, which is full-screen on phones.
 * From `sm` the list sits beside an open lecture, so the top nav's Lectures tab opens the default lecture directly.
 */
export function StudentChrome({ studentName, classLabel, shortClassLabel, defaultLectureId, children }: StudentChromeProps) {
  const { shell } = useMessages();
  const [section, lectureId] = useSelectedLayoutSegments();
  const inLecture = section === "lectures" && lectureId !== undefined;

  const pageTitles: Record<string, string> = {
    lectures: shell.lectures,
    doubts: shell.myDoubts,
    settings: shell.settings,
    join: shell.joinClass,
  };
  const lecturesTab = (href: string): NavTab => ({ href, label: shell.lectures, active: section === "lectures" });
  const otherTabs: NavTab[] = [
    { href: "/doubts", label: shell.myDoubts, active: section === "doubts" },
    { href: "/settings", label: shell.settings, active: section === "settings" },
  ];
  const topTabs = [lecturesTab(defaultLectureId ? `/lectures/${defaultLectureId}` : "/lectures"), ...otherTabs];
  const bottomTabs = [lecturesTab("/lectures"), ...otherTabs];

  return (
    <div
      className={cx(
        "flex min-h-0 flex-1 flex-col",
        inLecture && "max-sm:[--toast-offset:calc(var(--spacing)*42.5)]",
      )}
    >
      <ToastProvider>
        <header className="hidden h-15 shrink-0 items-center justify-between gap-4 border-b border-line bg-surface px-6 sm:flex">
          <p className="flex min-w-0 items-baseline gap-3">
            <span className="truncate font-serif text-20 font-semibold">{classLabel}</span>
            <span className="shrink-0 text-14 whitespace-nowrap text-ink-soft">{studentName}</span>
          </p>
          <TopTabs label={shell.navLabel} gap="student" items={topTabs} className="shrink-0" />
        </header>
        {!inLecture && (
          <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-line bg-surface px-4.5 sm:hidden">
            <h1 className="truncate font-serif text-21 font-semibold">{section && pageTitles[section]}</h1>
            <p className="max-w-1/2 shrink-0 truncate text-14 font-medium text-ink-soft">{shortClassLabel}</p>
          </header>
        )}
        <main className="min-h-0 flex-1">{children}</main>
        {!inLecture && <BottomNav label={shell.navLabel} items={bottomTabs} className="shrink-0 sm:hidden" />}
      </ToastProvider>
    </div>
  );
}
