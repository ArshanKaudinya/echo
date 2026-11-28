import Link from "next/link";
import { requireSession } from "@/server/auth/session";
import { SignOutButton } from "./sign-out-button";

export default async function SignedInLayout({ children }: LayoutProps<"/classes">) {
  const user = await requireSession();

  return (
    <div className="flex flex-1 flex-col">
      <header className="sticky top-0 z-10 border-b border-line bg-paper/95 backdrop-blur in-data-recording:hidden">
        <div className="mx-auto flex w-full max-w-md items-center justify-between gap-3 px-4 py-2">
          <Link href="/classes" className="flex min-h-11 items-center font-serif text-2xl font-semibold text-accent">
            Echo
          </Link>
          <div className="flex min-w-0 items-center gap-2">
            <span className="truncate text-sm text-ink-soft">{user.name}</span>
            <SignOutButton role={user.role} />
          </div>
        </div>
      </header>
      {children}
    </div>
  );
}
