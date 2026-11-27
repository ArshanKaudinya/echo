import { connection } from "next/server";
import { checkHealth } from "@/server/health";
import { healthItems, storageName } from "./health-items";

/** Mount inside <Suspense fallback={null}>: it waits on a database round trip. */
export async function StatusBanner() {
  await connection();
  const health = await checkHealth();

  if (health.ok) {
    return (
      <aside aria-label="System status" className="border-b border-line bg-paper-deep px-4 py-1.5 text-xs text-ink-soft">
        <span className="font-medium text-ink">All set</span> · Database connected · Audio on {storageName(health)} ·
        Speech-to-text, language model and embeddings ready
      </aside>
    );
  }

  const items = healthItems(health);
  const problems = items.filter((item) => item.needsAttention);
  const working = items.filter((item) => !item.needsAttention);

  return (
    <aside aria-label="System status" className="border-b border-line bg-accent-soft px-4 py-3 text-sm text-ink">
      <p className="font-semibold text-accent">Some features need setup</p>
      <ul className="mt-1 space-y-1">
        {problems.map((item) => (
          <li key={item.label} className="wrap-anywhere">
            <span className="font-medium">{item.label}:</span> <span className="text-danger">{item.detail}</span>
          </li>
        ))}
      </ul>
      {working.length > 0 && (
        <p className="mt-2 text-xs text-ink-soft wrap-anywhere">
          Working: {working.map((item) => `${item.label} (${item.detail})`).join(", ")}
        </p>
      )}
    </aside>
  );
}
