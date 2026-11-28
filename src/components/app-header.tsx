import Link from "next/link";
import type { ReactNode } from "react";
import type { AppLanguage } from "@/contracts/enums";
import { getMessages } from "@/i18n/messages";
import { cx } from "./ui/cx";

type AppHeaderProps = {
  language: AppLanguage;
  homeHref: string;
  classSwitcher?: ReactNode;
  tabs?: ReactNode;
  action?: ReactNode;
  account: ReactNode;
  className?: string;
};

/**
 * The one header for both roles at every width: where you are (brand, class), where you can go inside the class (tabs,
 * from `sm`), the class's main action, then the account. Pages below it never repeat the class name.
 */
export function AppHeader({ language, homeHref, classSwitcher, tabs, action, account, className }: AppHeaderProps) {
  const { shell, account: accountCopy } = getMessages(language);

  return (
    <header
      className={cx(
        "flex h-14 shrink-0 items-center justify-between gap-3 border-b border-line bg-surface px-4 sm:h-15 sm:gap-5 sm:px-5",
        className,
      )}
    >
      <div className="flex min-w-0 items-center gap-3">
        <Link
          href={homeHref}
          aria-label={accountCopy.home(shell.appName)}
          className="flex h-11 shrink-0 items-center rounded-tiny font-serif text-21 font-semibold text-ink no-underline hover:text-ink sm:text-20"
        >
          {shell.appName}
        </Link>
        {classSwitcher && <div className="flex min-w-0">{classSwitcher}</div>}
      </div>
      <div className="flex shrink-0 items-center gap-3 sm:gap-5">
        {tabs && <div className="hidden sm:flex">{tabs}</div>}
        {action}
        {account}
      </div>
    </header>
  );
}
