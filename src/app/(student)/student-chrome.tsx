"use client";

import { useSelectedLayoutSegments } from "next/navigation";
import type { ReactNode } from "react";
import type { AppLanguage } from "@/contracts/enums";
import { useMessages } from "@/i18n/i18n-provider";
import { AccountMenu } from "@/components/account-menu";
import { AppHeader } from "@/components/app-header";
import { cx } from "@/components/ui/cx";
import { BottomNav, TopTabs, type NavTab } from "@/components/ui/nav-tabs";
import { ToastProvider } from "@/components/ui/toast";
import { ClassSwitcher, type StudentClassOption } from "./class-switcher";
import { InAppHistoryProvider } from "./in-app-history";

type StudentChromeProps = {
  language: AppLanguage;
  studentName: string;
  classes: StudentClassOption[];
  children: ReactNode;
};

/**
 * Inside a joined class the header gains the class switcher and, from `sm`, the section tabs; phones get a bottom nav instead.
 * An open lecture is full-screen on phones, so it drops the header and the bottom nav there.
 */
export function StudentChrome({ language, studentName, classes, children }: StudentChromeProps) {
  const { shell } = useMessages();
  const [root, classId, section, lectureId] = useSelectedLayoutSegments();
  const currentClassId = root === "classes" && classes.some((joined) => joined.id === classId) ? classId : undefined;
  const inLecture = currentClassId !== undefined && section === "lectures" && lectureId !== undefined;

  const classTabs: NavTab[] = currentClassId
    ? [
        { href: `/classes/${currentClassId}`, label: shell.lectures, active: section !== "doubts" },
        { href: `/classes/${currentClassId}/doubts`, label: shell.myDoubts, active: section === "doubts" },
      ]
    : [];

  return (
    <div
      className={cx(
        "flex min-h-0 flex-1 flex-col",
        inLecture && "max-sm:[--toast-offset:calc(var(--spacing)*42.5)] sm:[--toast-offset:calc(var(--spacing)*20)]",
        !currentClassId && "max-sm:[--toast-offset:calc(var(--spacing)*6)]",
      )}
    >
      <InAppHistoryProvider>
        <ToastProvider>
          <AppHeader
            language={language}
            homeHref="/classes"
            classSwitcher={currentClassId && <ClassSwitcher classId={currentClassId} classes={classes} />}
            tabs={currentClassId && <TopTabs label={shell.navLabel} gap="student" items={classTabs} />}
            account={<AccountMenu name={studentName} role="student" settingsHref="/settings" />}
            className={inLecture ? "max-sm:hidden" : undefined}
          />
          <main className="min-h-0 flex-1">{children}</main>
          {currentClassId && !inLecture && (
            <BottomNav
              label={shell.navLabel}
              items={[...classTabs, { href: "/settings", label: shell.settings, active: false }]}
              className="shrink-0 sm:hidden"
            />
          )}
        </ToastProvider>
      </InAppHistoryProvider>
    </div>
  );
}
