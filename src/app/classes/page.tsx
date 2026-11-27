import Link from "next/link";
import type { ClassSummary } from "@/contracts/classes";
import type { SessionUser } from "@/contracts/session";
import { requireSession } from "@/server/auth/session";
import { listClasses } from "@/server/classes/classes";
import { DatabaseUnavailableNotice } from "@/components/database-unavailable-notice";
import { EmptyState } from "@/components/empty-state";
import { ScreenHeader } from "@/components/screen-header";
import { CreateClassForm } from "./create-class-form";
import { JoinClassForm } from "./join-class-form";

export default async function ClassesPage() {
  const user = await requireSession();

  return (
    <main className="mx-auto w-full max-w-md flex-1 space-y-8 px-4 py-6">
      <ScreenHeader title="Your classes" subtitle={`Namaste, ${user.name}.`} />
      {user.role === "teacher" ? <CreateClassForm /> : <JoinClassForm />}
      <section className="space-y-3">
        <h2 className="font-serif text-xl font-semibold">
          {user.role === "teacher" ? "Classes you teach" : "Classes you've joined"}
        </h2>
        <ClassList user={user} />
      </section>
    </main>
  );
}

async function ClassList({ user }: { user: SessionUser }) {
  let classList: ClassSummary[];
  try {
    classList = await listClasses(user);
  } catch (error) {
    console.error("[classes] could not list classes", error);
    return <DatabaseUnavailableNotice />;
  }

  if (classList.length === 0) {
    return (
      <EmptyState>
        {user.role === "teacher"
          ? "No classes yet. Create one, then share its code with your students."
          : "Classes you join will show up here."}
      </EmptyState>
    );
  }

  return (
    <ul className="space-y-3">
      {classList.map((summary) => (
        <li key={summary.id}>
          <Link
            href={`/classes/${summary.id}`}
            className="flex min-h-16 items-center justify-between gap-3 rounded-2xl border border-line bg-paper-raised px-5 py-3 hover:bg-paper-deep"
          >
            <span className="min-w-0">
              <span className="block truncate font-semibold">{summary.name}</span>
              <span className="block truncate text-sm text-ink-soft">
                {user.role === "teacher" ? "Tap to record and publish" : summary.teacherName}
              </span>
            </span>
            {user.role === "teacher" && (
              <span className="shrink-0 font-mono font-semibold tracking-widest">{summary.code}</span>
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
}
