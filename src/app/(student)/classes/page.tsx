import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getMessages } from "@/i18n/messages";
import { viewerLanguage } from "@/i18n/viewer-language";
import { requireSession } from "@/server/auth/session";
import { listJoinedClasses } from "@/server/student/student-classes";
import { listStudentLectures } from "@/server/student/student-lectures";
import { ClassCard } from "./class-card";
import { buildClassCards } from "./class-cards";

export async function generateMetadata(): Promise<Metadata> {
  const user = await requireSession();
  return { title: getMessages(await viewerLanguage(user)).home.title };
}

export default async function HomePage() {
  const user = await requireSession();
  const [classes, lectures, language] = await Promise.all([
    listJoinedClasses(user),
    listStudentLectures(user.userId),
    viewerLanguage(user),
  ]);
  if (classes.length === 0) redirect("/join");
  const messages = getMessages(language);

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto flex max-w-260 flex-col gap-6 px-4 pt-6 pb-12 sm:px-8 sm:pt-10">
        <div className="flex flex-col gap-1.5">
          <h1 className="font-serif text-28 leading-9 font-semibold">{messages.home.title}</h1>
          <p className="max-w-140 text-15 leading-normal text-ink-soft">{messages.home.homeHint}</p>
        </div>
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {buildClassCards(classes, lectures).map((card) => (
            <li key={card.classInfo.id} className="flex">
              <ClassCard card={card} messages={messages} />
            </li>
          ))}
          <li className="flex">
            <Link
              href="/join"
              className="flex min-h-40 w-full flex-col items-start justify-center gap-3 rounded-card border border-dashed border-control-edge p-4.5 text-ink no-underline hover:border-ink hover:text-ink"
            >
              <span
                aria-hidden="true"
                className="grid size-10 place-items-center rounded-pill bg-track text-22 leading-none font-semibold"
              >
                +
              </span>
              <span className="flex flex-col gap-0.5">
                <span className="text-16 font-semibold">{messages.home.joinAnother}</span>
                <span className="text-14 leading-snug text-ink-soft">{messages.home.joinHint}</span>
              </span>
            </Link>
          </li>
        </ul>
      </div>
    </div>
  );
}
