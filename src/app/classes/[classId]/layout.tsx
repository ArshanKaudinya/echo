import { notFound } from "next/navigation";
import { Id } from "@/contracts/common";
import type { ClassSummary } from "@/contracts/classes";
import { requireSession } from "@/server/auth/session";
import { findAccessibleClass } from "@/server/classes/access";
import { DatabaseUnavailableNotice } from "@/components/database-unavailable-notice";
import { ClassNav, type ClassNavItem } from "./class-nav";

export default async function ClassLayout({ children, params }: LayoutProps<"/classes/[classId]">) {
  const { classId } = await params;
  if (!Id.safeParse(classId).success) notFound();
  const user = await requireSession();

  let classSummary: ClassSummary | null;
  try {
    classSummary = await findAccessibleClass(classId, user);
  } catch (error) {
    console.error("[class] could not load class", error);
    return (
      <main className="mx-auto w-full max-w-md flex-1 px-4 pt-6">
        <DatabaseUnavailableNotice />
      </main>
    );
  }
  if (!classSummary) notFound();

  const classHref = `/classes/${classId}`;
  const navItems: ClassNavItem[] =
    user.role === "teacher"
      ? [
          { label: "Home", href: classHref, segment: null, icon: "home" },
          { label: "Record", href: `${classHref}/record`, segment: "record", icon: "record" },
          { label: "Doubt Wall", href: `${classHref}/doubts`, segment: "doubts", icon: "wall" },
        ]
      : [
          { label: "Home", href: classHref, segment: null, icon: "home" },
          { label: "Doubt Wall", href: `${classHref}/doubts`, segment: "doubts", icon: "wall" },
        ];

  return (
    <>
      <div className="mx-auto flex w-full max-w-md items-baseline justify-between gap-3 px-4 pt-4">
        <p className="truncate font-serif text-lg font-semibold">{classSummary.name}</p>
        {user.role === "teacher" && (
          <p className="shrink-0 text-sm text-ink-soft">
            Code <span className="font-mono font-semibold tracking-widest text-ink">{classSummary.code}</span>
          </p>
        )}
      </div>
      <main className="mx-auto w-full max-w-md flex-1 space-y-6 px-4 pt-4 pb-28">{children}</main>
      <ClassNav items={navItems} />
    </>
  );
}
