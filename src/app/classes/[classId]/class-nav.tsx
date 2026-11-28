"use client";

import Link from "next/link";
import { useSelectedLayoutSegment } from "next/navigation";

export type ClassNavItem = {
  label: string;
  href: string;
  /** The child route segment this item opens; null for the class home. */
  segment: string | null;
  icon: "home" | "record" | "wall";
};

/** Hidden while the recorder marks `<html data-recording>`, so leaving the page can't cut a recording short. */
export function ClassNav({ items }: { items: ClassNavItem[] }) {
  const activeSegment = useSelectedLayoutSegment();

  return (
    <nav
      aria-label="Class"
      className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-paper/95 pb-[env(safe-area-inset-bottom)] backdrop-blur in-data-recording:hidden"
    >
      <ul className={`mx-auto grid w-full max-w-md ${items.length === 2 ? "grid-cols-2" : "grid-cols-3"}`}>
        {items.map((item) => {
          const isActive = item.segment === activeSegment;
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={`flex min-h-16 flex-col items-center justify-center gap-1 text-sm font-medium ${
                  isActive ? "text-accent" : "text-ink-soft hover:text-ink"
                }`}
              >
                <NavIcon icon={item.icon} />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function NavIcon({ icon }: { icon: ClassNavItem["icon"] }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="size-6"
    >
      {icon === "home" && <path d="M3 11 12 4l9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" />}
      {icon === "record" && (
        <>
          <circle cx="12" cy="12" r="9" />
          <circle cx="12" cy="12" r="4" fill="currentColor" />
        </>
      )}
      {icon === "wall" && (
        <>
          <rect x="3" y="4" width="18" height="6" rx="1.5" />
          <rect x="3" y="14" width="18" height="6" rx="1.5" />
        </>
      )}
    </svg>
  );
}
