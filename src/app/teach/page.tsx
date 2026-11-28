import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { TeacherClassCard } from "@/contracts/teacher";
import { AccountMenu } from "@/components/account-menu";
import { AppHeader } from "@/components/app-header";
import { cx } from "@/components/ui/cx";
import { Pill } from "@/components/ui/pill";
import { getMessages, type Messages } from "@/i18n/messages";
import { viewerLanguage } from "@/i18n/viewer-language";
import { requireSession } from "@/server/auth/session";
import { listTeacherClassCards } from "@/server/teacher/teacher-class-cards";

export const metadata: Metadata = { title: getMessages("en").teacherHome.title };

const tileClass = "flex min-h-40 w-full flex-col rounded-card p-4.5 text-ink no-underline hover:border-ink hover:text-ink";

function ClassTile({ card, copy }: { card: TeacherClassCard; copy: Pick<Messages, "teacher" | "teacherHome"> }) {
  const { teacher, teacherHome: t } = copy;
  return (
    <Link href={`/teach/${card.id}`} className={cx(tileClass, "gap-5 border border-line bg-surface")}>
      <span className="flex items-start justify-between gap-3">
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="font-serif text-21 leading-7 font-semibold">{card.name}</span>
          {card.subject && <span className="text-14 text-ink-soft">{card.subject}</span>}
        </span>
        <span className="shrink-0 rounded-small bg-track px-2.5 py-1 font-mono text-13 font-semibold tracking-widest">
          <span className="sr-only">{teacher.classCode} </span>
          {card.code}
        </span>
      </span>
      <span className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-1.5 border-t border-row-line pt-3.5 text-14 text-ink-soft">
        <span>{t.studentCount(card.studentCount)}</span>
        <span aria-hidden="true">·</span>
        <span>{t.lectureCount(card.lectureCount)}</span>
        <span aria-hidden="true">·</span>
        {card.openDoubtCount > 0 ? (
          <Pill variant="highlight" size={13}>
            {t.openDoubtCount(card.openDoubtCount)}
          </Pill>
        ) : (
          <span>{t.openDoubtCount(0)}</span>
        )}
      </span>
    </Link>
  );
}

export default async function TeachHomePage() {
  const user = await requireSession();
  if (user.role !== "teacher") redirect("/");

  const [cards, language] = await Promise.all([listTeacherClassCards(user.userId), viewerLanguage(user)]);
  if (cards.length === 0) redirect("/teach/new");
  const copy = getMessages(language);
  const t = copy.teacherHome;

  return (
    <>
      <AppHeader language={language} homeHref="/teach" account={<AccountMenu name={user.name} role="teacher" />} />
      <main className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex max-w-260 flex-col gap-6 px-4 pt-6 pb-12 sm:px-8 sm:pt-10">
          <div className="flex flex-col gap-1.5">
            <h1 className="font-serif text-28 leading-9 font-semibold">{t.title}</h1>
            <p className="max-w-140 text-15 leading-normal text-ink-soft">{t.homeHint}</p>
          </div>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {cards.map((card) => (
              <li key={card.id} className="flex">
                <ClassTile card={card} copy={copy} />
              </li>
            ))}
            <li className="flex">
              <Link
                href="/teach/new"
                className={cx(tileClass, "items-start justify-center gap-3 border border-dashed border-control-edge")}
              >
                <span
                  aria-hidden="true"
                  className="grid size-10 place-items-center rounded-pill bg-track text-22 leading-none font-semibold"
                >
                  +
                </span>
                <span className="flex flex-col gap-0.5">
                  <span className="text-16 font-semibold">{t.newClass}</span>
                  <span className="text-14 leading-snug text-ink-soft">{t.newClassHint}</span>
                </span>
              </Link>
            </li>
          </ul>
        </div>
      </main>
    </>
  );
}
