export function DatabaseUnavailableNotice() {
  return (
    <div role="status" className="rounded-menu border border-draft-edge bg-draft px-4 py-3.5">
      <p className="text-15 font-semibold text-ink">Database unavailable</p>
      <p className="text-14 leading-normal text-ink-soft">
        Echo can&apos;t reach its database right now. Please try again soon.
      </p>
    </div>
  );
}
