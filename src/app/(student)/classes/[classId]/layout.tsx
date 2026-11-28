import Link from "next/link";
import { notFound } from "next/navigation";
import { Id } from "@/contracts/common";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getMessages } from "@/i18n/messages";
import { viewerLanguage } from "@/i18n/viewer-language";
import { requireSession } from "@/server/auth/session";
import { findClassPreview, listJoinedClasses } from "@/server/student/student-classes";

export default async function ClassLayout({ children, params }: LayoutProps<"/classes/[classId]">) {
  const [{ classId }, user] = await Promise.all([params, requireSession()]);
  if (!Id.safeParse(classId).success) notFound();

  const classes = await listJoinedClasses(user);
  if (classes.some((joined) => joined.id === classId)) return children;

  const [preview, language] = await Promise.all([findClassPreview(classId), viewerLanguage(user)]);
  if (!preview) notFound();
  const { lectures, shell } = getMessages(language);

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-120 px-4 pt-10 pb-10">
        <Card padding={18} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="font-serif text-24 leading-tight font-semibold">{preview.subject ?? preview.name}</h1>
            <p className="text-14 text-ink-soft">
              {preview.subject ? `${preview.name} · ${preview.teacherName}` : preview.teacherName}
            </p>
          </div>
          <p className="text-16 leading-normal">{lectures.notMember}</p>
          <Link href="/join" className={buttonClass({ size: 48 })}>
            {shell.joinClass}
          </Link>
        </Card>
      </div>
    </div>
  );
}
