import type { HealthResponse } from "@/contracts/health";
import { healthItems } from "./health-items";

/** Operator-facing and English-only: the details name environment variables. Renders nothing when Echo is healthy. */
export function StatusBanner({ health }: { health: HealthResponse }) {
  if (health.ok) return null;

  const items = healthItems(health);
  const problems = items.filter((item) => item.needsAttention);
  const working = items.filter((item) => !item.needsAttention);

  return (
    <aside
      aria-label="System status"
      lang="en-IN"
      className="shrink-0 border-b border-draft-edge bg-draft px-4 py-2.5 text-14 leading-snug text-ink sm:px-6"
    >
      <p className="font-semibold">Some features need setup</p>
      <ul className="mt-0.5">
        {problems.map((item) => (
          <li key={item.label} className="wrap-anywhere">
            <span className="font-medium">{item.label}:</span> <span className="text-danger">{item.detail}</span>
          </li>
        ))}
      </ul>
      {working.length > 0 && (
        <p className="mt-1 text-13 text-ink-soft wrap-anywhere">
          Working: {working.map((item) => `${item.label} (${item.detail})`).join(", ")}
        </p>
      )}
    </aside>
  );
}
