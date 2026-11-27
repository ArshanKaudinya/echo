import Link from "next/link";
import type { Role } from "@/contracts/enums";

const AUDIENCE: Record<Role, string> = { teacher: "teachers", student: "students" };

export function WrongRoleNotice({ intendedRole, backHref }: { intendedRole: Role; backHref: string }) {
  return (
    <div className="space-y-4 rounded-2xl border border-line bg-paper-raised px-5 py-8 text-center">
      <p className="font-serif text-2xl font-semibold">This screen is for {AUDIENCE[intendedRole]}.</p>
      <Link
        href={backHref}
        className="inline-flex min-h-11 items-center rounded-full border border-line px-5 font-medium hover:bg-paper-deep"
      >
        Go back
      </Link>
    </div>
  );
}
