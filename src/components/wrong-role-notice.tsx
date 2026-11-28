import Link from "next/link";
import type { Role } from "@/contracts/enums";
import { buttonClass } from "./ui/button";

const AUDIENCE: Record<Role, string> = { teacher: "teachers", student: "students" };

export function WrongRoleNotice({ intendedRole, backHref }: { intendedRole: Role; backHref: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-menu border border-draft-edge bg-draft px-4 py-3.5">
      <p className="text-15 font-semibold text-ink">This screen is for {AUDIENCE[intendedRole]}.</p>
      <Link href={backHref} className={buttonClass({ variant: "quiet", size: 36 })}>
        Go back
      </Link>
    </div>
  );
}
