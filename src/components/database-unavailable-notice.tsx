export function DatabaseUnavailableNotice() {
  return (
    <div role="status" className="rounded-2xl border border-danger/40 bg-accent-soft px-4 py-3">
      <p className="font-semibold text-danger">Database unavailable</p>
      <p className="text-sm text-ink-soft">Echo can&apos;t reach its database right now. Please try again soon.</p>
    </div>
  );
}
