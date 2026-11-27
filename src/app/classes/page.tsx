import { ClassName } from "@/contracts/classes";
import { CLASS_CODE_LENGTH } from "@/contracts/enums";
import { requireSession } from "@/server/auth/session";
import { ComingSoon } from "@/components/coming-soon";
import { EmptyState } from "@/components/empty-state";
import { ScreenHeader } from "@/components/screen-header";
import { card, primaryButton, textInput } from "@/components/styles";

export default async function ClassesPage() {
  const user = await requireSession();

  return (
    <main className="mx-auto w-full max-w-md flex-1 space-y-8 px-4 py-6">
      <ScreenHeader title="Your classes" subtitle={`Namaste, ${user.name}.`} />
      {user.role === "teacher" ? <TeacherClasses /> : <StudentClasses />}
    </main>
  );
}

function TeacherClasses() {
  return (
    <>
      <form className={`${card} space-y-4`}>
        <h2 className="font-serif text-xl font-semibold">Create a class</h2>
        <div className="space-y-2">
          <label htmlFor="class-name" className="block font-medium">
            Class name
          </label>
          <input
            id="class-name"
            name="name"
            required
            maxLength={ClassName.maxLength ?? undefined}
            placeholder="e.g. Class 11 Chemistry"
            className={textInput}
          />
        </div>
        <button type="submit" disabled className={`${primaryButton} w-full`}>
          Create class
        </button>
        <ComingSoon />
      </form>

      <section className="space-y-3">
        <h2 className="font-serif text-xl font-semibold">Classes you teach</h2>
        <EmptyState>No classes yet. Create one, then share its code with your students.</EmptyState>
      </section>
    </>
  );
}

function StudentClasses() {
  return (
    <>
      <form className={`${card} space-y-4`}>
        <h2 className="font-serif text-xl font-semibold">Join a class</h2>
        <div className="space-y-2">
          <label htmlFor="class-code" className="block font-medium">
            Class code from your teacher
          </label>
          <input
            id="class-code"
            name="code"
            required
            minLength={CLASS_CODE_LENGTH}
            maxLength={CLASS_CODE_LENGTH}
            pattern={`[A-Za-z0-9]{${CLASS_CODE_LENGTH}}`}
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            className={`${textInput} text-center font-mono text-2xl tracking-[0.5em] uppercase`}
          />
        </div>
        <button type="submit" disabled className={`${primaryButton} w-full`}>
          Join class
        </button>
        <ComingSoon />
      </form>

      <section className="space-y-3">
        <h2 className="font-serif text-xl font-semibold">Classes you&apos;ve joined</h2>
        <EmptyState>Classes you join will show up here.</EmptyState>
      </section>
    </>
  );
}
