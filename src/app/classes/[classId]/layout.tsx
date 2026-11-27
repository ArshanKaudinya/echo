import { notFound } from "next/navigation";
import { Id } from "@/contracts/common";
import { requireSession } from "@/server/auth/session";
import { ClassNav, type ClassNavItem } from "./class-nav";

export default async function ClassLayout({ children, params }: LayoutProps<"/classes/[classId]">) {
  const { classId } = await params;
  if (!Id.safeParse(classId).success) notFound();
  const user = await requireSession();

  const classHref = `/classes/${classId}`;
  const navItems: ClassNavItem[] = [
    { label: "Home", href: classHref, segment: null, icon: "home" },
    user.role === "teacher"
      ? { label: "Record", href: `${classHref}/record`, segment: "record", icon: "record" }
      : { label: "Ask", href: `${classHref}/conversation`, segment: "conversation", icon: "mic" },
    { label: "Doubt Wall", href: `${classHref}/doubts`, segment: "doubts", icon: "wall" },
  ];

  return (
    <>
      <main className="mx-auto w-full max-w-md flex-1 space-y-6 px-4 pt-6 pb-28">{children}</main>
      <ClassNav items={navItems} />
    </>
  );
}
