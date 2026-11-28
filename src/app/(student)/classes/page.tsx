import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { buttonClass } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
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
      <div className="mx-auto flex max-w-260 flex-col gap-5 px-4 pt-6 pb-10 sm:gap-6 sm:px-6 sm:pt-10">
        <h1 className="font-serif text-26 font-semibold sm:text-30">{messages.home.title}</h1>
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(16rem,1fr))] sm:gap-4">
          {buildClassCards(classes, lectures).map((card) => (
            <li key={card.classInfo.id}>
              <ClassCard card={card} messages={messages} />
            </li>
          ))}
        </ul>
        <Link href="/join" className={cx(buttonClass({ variant: "quiet", size: 44 }), "self-start")}>
          {messages.home.joinAnother}
        </Link>
      </div>
    </div>
  );
}
