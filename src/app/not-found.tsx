import Link from "next/link";
import { primaryButton } from "@/components/styles";

export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-4 px-4 py-10 text-center">
      <h1 className="font-serif text-3xl font-semibold">Page not found</h1>
      <p className="text-ink-soft">This link doesn&apos;t lead to a class or lecture Echo knows about.</p>
      <Link href="/" className={primaryButton}>
        Back to Echo
      </Link>
    </main>
  );
}
