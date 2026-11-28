import Link from "next/link";
import type { DoubtBucket } from "@/contracts/insights";

const MINUTE_MS = 60_000;

/** e.g. "05–10" for the stretch from 5 to 10 minutes. */
function stretchLabel(bucket: DoubtBucket, bucketMinutes: number): string {
  const startMinute = bucket.startMs / MINUTE_MS;
  return `${String(startMinute).padStart(2, "0")}–${String(startMinute + bucketMinutes).padStart(2, "0")}`;
}

function describeStretch(bucket: DoubtBucket, bucketMinutes: number): string {
  const startMinute = bucket.startMs / MINUTE_MS;
  const doubts = bucket.doubtCount === 1 ? "1 doubt" : `${bucket.doubtCount} doubts`;
  return `${doubts} between ${startMinute} and ${startMinute + bucketMinutes} minutes`;
}

/** One bar per stretch of the lecture; tapping a bar with doubts filters Echo's answers to it. */
export function DoubtChart({
  buckets,
  bucketMinutes,
  selectedIndex,
  pageHref,
}: {
  buckets: DoubtBucket[];
  bucketMinutes: number;
  selectedIndex: number | null;
  pageHref: string;
}) {
  const mostDoubts = Math.max(0, ...buckets.map((bucket) => bucket.doubtCount));
  if (mostDoubts === 0) {
    return (
      <div className="flex h-40 items-end rounded-2xl border border-line bg-paper-raised p-4">
        <p className="w-full border-t border-line pt-2 text-center text-sm text-ink-soft">No doubts for this lecture yet.</p>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-line bg-paper-raised p-3">
      <table className="sr-only">
        <caption>Doubts per {bucketMinutes}-minute stretch</caption>
        <thead>
          <tr>
            <th scope="col">Minutes</th>
            <th scope="col">Doubts</th>
          </tr>
        </thead>
        <tbody>
          {buckets.map((bucket) => (
            <tr key={bucket.startMs}>
              <td>{stretchLabel(bucket, bucketMinutes)}</td>
              <td>{bucket.doubtCount}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <ol className="space-y-1">
        {buckets.map((bucket, index) => {
          const isSelected = index === selectedIndex;
          const row = (
            <>
              <span className="w-14 shrink-0 font-mono text-sm tabular-nums text-ink-soft">
                {stretchLabel(bucket, bucketMinutes)}
              </span>
              <span className="h-5 flex-1 overflow-hidden rounded-full bg-paper-deep">
                <span
                  className={`block h-full rounded-full ${isSelected ? "bg-accent-deep" : "bg-accent"}`}
                  style={{ width: `${(bucket.doubtCount / mostDoubts) * 100}%` }}
                />
              </span>
              <span className="w-8 shrink-0 text-right font-semibold tabular-nums">{bucket.doubtCount}</span>
            </>
          );
          const rowClass = "flex min-h-11 items-center gap-3 rounded-xl px-2";
          return (
            <li key={bucket.startMs}>
              {bucket.doubtCount === 0 ? (
                <div aria-hidden="true" className={rowClass}>
                  {row}
                </div>
              ) : (
                <Link
                  href={isSelected ? `${pageHref}#answers` : `${pageHref}?stretch=${index}#answers`}
                  replace
                  aria-label={describeStretch(bucket, bucketMinutes)}
                  aria-current={isSelected ? "true" : undefined}
                  className={`${rowClass} ${isSelected ? "bg-accent-soft" : "hover:bg-paper-deep"}`}
                >
                  {row}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
