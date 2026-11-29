import Link from "next/link";
import { APP_LANGUAGES, type AppLanguage } from "@/contracts/enums";
import { cx } from "@/components/ui/cx";

type LanguageToggleProps = {
  label: string;
  current: AppLanguage;
  names: Record<AppLanguage, string>;
  /** Already checked by `safeNextPath`; kept so switching language doesn't lose a join or lecture link. */
  next: string | null;
};

/** The sign-in screen's language, before there is an account to hold it. Links, so it works before JavaScript loads. */
export function LanguageToggle({ label, current, names, next }: LanguageToggleProps) {
  return (
    <nav aria-label={label} className="flex shrink-0 gap-0.5 rounded-pill bg-track p-0.5">
      {APP_LANGUAGES.map((language) => (
        <Link
          key={language}
          href={signInHref(language, next)}
          lang={language}
          hrefLang={language}
          aria-current={language === current ? "true" : undefined}
          replace
          scroll={false}
          className={cx(
            "flex min-h-11 items-center rounded-pill px-3.5 text-14 font-semibold no-underline",
            language === current ? "bg-surface text-ink" : "text-ink-soft hover:text-ink",
          )}
        >
          {names[language]}
        </Link>
      ))}
    </nav>
  );
}

function signInHref(language: AppLanguage, next: string | null): string {
  const query = new URLSearchParams({ lang: language });
  if (next) query.set("next", next);
  return `/?${query}`;
}
