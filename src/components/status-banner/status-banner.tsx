import type { HealthResponse } from "@/contracts/health";
import { healthItems } from "./health-items";

/**
 * One line naming what needs setup, with the full list behind "Details". Operator-facing and English-only: the
 * details name environment variables. Renders nothing when Echo is healthy.
 */
export function StatusBanner({ health }: { health: HealthResponse }) {
  if (health.ok) return null;

  const items = healthItems(health);
  const problems = items.filter((item) => item.needsAttention);
  const working = items.filter((item) => !item.needsAttention);

  return (
    <aside
      aria-label="System status"
      lang="en-IN"
      className="shrink-0 border-b border-draft-edge bg-draft text-14 leading-snug text-ink"
    >
      <details className="group">
        <summary className="flex min-h-11 cursor-pointer items-center gap-3 px-4 sm:px-6">
          <span className="min-w-0 flex-1 truncate">
            <span className="font-semibold">Needs setup:</span> {problems.map((item) => item.label).join(", ")}
          </span>
          <span className="shrink-0 font-semibold underline underline-offset-2">
            <span className="group-open:hidden">Details</span>
            <span className="hidden group-open:inline">Hide details</span>
          </span>
        </summary>
        <div className="flex flex-col gap-1 px-4 pb-2.5 sm:px-6">
          <ul>
            {problems.map((item) => (
              <li key={item.label} className="wrap-anywhere">
                <span className="font-medium">{item.label}:</span> <span className="text-danger">{item.detail}</span>
              </li>
            ))}
          </ul>
          {working.length > 0 && (
            <p className="text-13 text-ink-soft wrap-anywhere">
              Working: {working.map((item) => `${item.label} (${item.detail})`).join(", ")}
            </p>
          )}
        </div>
      </details>
    </aside>
  );
}
