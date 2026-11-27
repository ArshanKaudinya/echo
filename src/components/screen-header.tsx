export function ScreenHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <header className="space-y-1">
      <h1 className="font-serif text-3xl leading-tight font-semibold">{title}</h1>
      {subtitle && <p className="text-ink-soft">{subtitle}</p>}
    </header>
  );
}
