import { redirect } from "next/navigation";
import { PersonName } from "@/contracts/session";
import { getSession } from "@/server/auth/session";
import { SignInForm } from "./sign-in-form";

export default async function SignInPage() {
  if (await getSession()) redirect("/classes");

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-8 px-4 py-10">
      <header className="space-y-2">
        <p className="font-serif text-5xl font-semibold text-accent">Echo</p>
        <h1 className="font-serif text-2xl leading-snug">Your teacher&apos;s classes, ready to answer your doubts.</h1>
      </header>
      <SignInForm nameMaxLength={PersonName.maxLength ?? undefined} />
    </main>
  );
}
