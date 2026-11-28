import { Card } from "@/components/ui/card";
import { SectionLabel } from "@/components/ui/section-label";
import { SignOutButton } from "@/components/sign-out-button";
import { getMessages } from "@/i18n/messages";
import { requireSession } from "@/server/auth/session";
import { listClasses } from "@/server/classes/classes";
import { findPreferences } from "@/server/users/preferences";
import { JoinClassForm } from "../join-class-form";
import { PreferenceControls } from "./preference-controls";

export default async function SettingsPage() {
  const user = await requireSession();
  const [preferences, classes] = await Promise.all([findPreferences(user.userId), listClasses(user)]);
  const { settings } = getMessages(preferences.appLanguage);

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto flex max-w-140 flex-col gap-5.5 px-4 pt-6 pb-10">
        <h1 className="sr-only font-serif text-28 font-semibold sm:not-sr-only">{settings.title}</h1>
        <PreferenceControls preferences={preferences} />
        <section className="flex flex-col gap-2">
          <SectionLabel level={2} size={12} className="px-1">
            {settings.yourClasses}
          </SectionLabel>
          <Card padding={16} className="flex flex-col gap-4">
            {classes.length > 0 && (
              <ul className="flex flex-col gap-3">
                {classes.map((joined) => (
                  <li key={joined.id} className="flex flex-col">
                    <span className="text-15 font-semibold">
                      {joined.subject ? `${joined.name} · ${joined.subject}` : joined.name}
                    </span>
                    <span className="text-14 text-ink-soft">{joined.teacherName}</span>
                  </li>
                ))}
              </ul>
            )}
            <JoinClassForm />
          </Card>
        </section>
        <div className="flex flex-col">
          <SignOutButton role="student" look={{ variant: "outline", size: 48 }} />
        </div>
      </div>
    </div>
  );
}
