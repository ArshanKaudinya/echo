import Link from "next/link";
import { cx } from "./cx";

export type NavTab = { href: string; label: string; active: boolean };

type TopTabsGap = "student" | "teacher";

const topTabsGapClass: Record<TopTabsGap, string> = {
  student: "gap-7",
  teacher: "gap-5",
};

type TopTabsProps = {
  label: string;
  items: NavTab[];
  gap: TopTabsGap;
  className?: string;
};

export function TopTabs({ label, items, gap, className }: TopTabsProps) {
  return (
    <nav aria-label={label} className={cx("flex h-15", topTabsGapClass[gap], className)}>
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={item.active ? "page" : undefined}
          className={cx(
            "relative flex h-15 items-center px-0.5 text-15 font-semibold whitespace-nowrap",
            item.active ? "text-ink" : "text-ink-soft hover:text-ink",
          )}
        >
          {item.label}
          {item.active && (
            <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-1 rounded-t-bar bg-highlight-strong" />
          )}
        </Link>
      ))}
    </nav>
  );
}

type BottomNavProps = {
  label: string;
  items: NavTab[];
  className?: string;
};

export function BottomNav({ label, items, className }: BottomNavProps) {
  return (
    <nav
      aria-label={label}
      className={cx(
        "grid auto-cols-fr grid-flow-col border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]",
        className,
      )}
    >
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={item.active ? "page" : undefined}
          className={cx(
            "flex h-15 flex-col items-center justify-center gap-1 text-14 font-semibold -outline-offset-3",
            item.active ? "text-ink" : "text-ink-soft",
          )}
        >
          {item.label}
          <span
            aria-hidden="true"
            className={cx("h-1 w-7 rounded-bar", item.active ? "bg-highlight-strong" : "bg-transparent")}
          />
        </Link>
      ))}
    </nav>
  );
}
