import Link from "next/link";
import type { LineRef } from "@/contracts/lines";
import { formatClock } from "@/app/_shared/format";
import { cx } from "@/components/ui/cx";

/** The moment a class doubt is about, as its time and the start of the teacher's sentence, opening the transcript there. */
export function DoubtLineLink({ line, href, className }: { line: LineRef; href: string; className?: string }) {
  return (
    <Link
      href={href}
      className={cx("flex min-w-0 items-baseline gap-2 py-1 text-13 text-ink-soft no-underline hover:text-ink", className)}
    >
      <span className="shrink-0 font-mono text-12 font-semibold text-ink">{formatClock(line.startMs)}</span>{" "}
      <span className="min-w-0 truncate">{line.text}</span>
    </Link>
  );
}
