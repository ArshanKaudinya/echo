import type { Metadata } from "next";
import Link from "next/link";
import type { AppLanguage } from "@/contracts/enums";
import { Card } from "@/components/ui/card";
import { SectionLabel } from "@/components/ui/section-label";
import { SignOutButton } from "@/components/sign-out-button";
import { getMessages } from "@/i18n/messages";
import { viewerLanguage } from "@/i18n/viewer-language";
import { getSession, requireSession } from "@/server/auth/session";
import { listClasses } from "@/server/classes/classes";
import { findPreferences } from "@/server/users/preferences";
import { JoinClassForm } from "../join-class-form";
import { LeaveClassButton } from "./leave-class-button";
import { PreferenceControls } from "./preference-controls";

export async function generateMetadata(): Promise<Metadata> {
  const language = await viewerLanguage(await getSession()).catch((): AppLanguage => "en");
  return { title: getMessages(language).settings.title };
}

export default async function SettingsPage() {
  const user = await requireSession();
  const [preferences, classes] = await Promise.all([findPreferences(user.userId), listClasses(user)]);
  const { settings } = getMessages(preferences.appLanguage);

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto flex max-w-140 flex-col gap-5.5 px-4 pt-6 pb-[calc(var(--spacing)*16+env(safe-area-inset-bottom))]">
        <h1 className="font-serif text-28 font-semibold">{settings.title}</h1>
        <section className="flex flex-col gap-2">
          <SectionLabel level={2} size={12} className="px-1">
            {settings.account}
          </SectionLabel>
          <Card padding={16} className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 flex-col">
              <span className="truncate text-17 font-semibold">{user.name}</span>
              <span className="text-14 text-ink-soft">{settings.roleStudent}</span>
            </div>
            <SignOutButton role="student" look={{ variant: "quiet", size: 44 }} />
          </Card>
        </section>
        <PreferenceControls preferences={preferences} />
        <section className="flex flex-col gap-2">
          <SectionLabel level={2} size={12} className="px-1">
            {settings.yourClasses}
          </SectionLabel>
          <Card padding={0}>
            {classes.length > 0 && (
              <ul className="divide-y divide-row-line border-b border-line">
                {classes.map((joined) => (
                  <li key={joined.id} className="flex items-center gap-2 pr-4">
                    <Link
                      href={`/classes/${joined.id}`}
                      className="flex min-h-15 min-w-0 flex-1 flex-col justify-center py-3 pl-4 -outline-offset-3 hover:bg-hover-fill"
                    >
                      <span className="truncate text-15 font-semibold">
                        {joined.subject ? `${joined.name} · ${joined.subject}` : joined.name}
                      </span>
                      <span className="truncate text-14 text-ink-soft">{joined.teacherName}</span>
                    </Link>
                    <LeaveClassButton joinedClass={{ id: joined.id, name: joined.name }} />
                  </li>
                ))}
              </ul>
            )}
            <div className="p-4">
              <JoinClassForm />
            </div>
          </Card>
        </section>
      </div>
    </div>
  );
}
