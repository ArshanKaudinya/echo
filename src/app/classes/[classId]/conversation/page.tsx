import { FOLLOW_UP_KINDS, HOME_LANGUAGES, HOME_LANGUAGE_NAMES, type FollowUpKind } from "@/contracts/enums";
import { getLanguageModel, getSpeechToText } from "@/server/adapters";
import { requireSession } from "@/server/auth/session";
import { ComingSoon } from "@/components/coming-soon";
import { EmptyState } from "@/components/empty-state";
import { KeyNotSetNotice } from "@/components/key-not-set-notice";
import { MicIcon } from "@/components/mic-icon";
import { secondaryButton } from "@/components/styles";
import { WrongRoleNotice } from "@/components/wrong-role-notice";

const FOLLOW_UP_LABELS: Record<FollowUpKind, string> = {
  simpler: "Explain it more simply",
  example: "Give me an example",
  deeper: "Go deeper",
};

export default async function ConversationPage({ params }: PageProps<"/classes/[classId]/conversation">) {
  const { classId } = await params;
  const user = await requireSession();
  if (user.role !== "student") return <WrongRoleNotice intendedRole="student" backHref={`/classes/${classId}`} />;

  const canHear = getSpeechToText().isConfigured();
  const canAnswer = getLanguageModel().isConfigured();

  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <h1 className="font-serif text-3xl font-semibold">Ask Echo</h1>
        <HomeLanguagePicker />
      </div>

      {!canHear && (
        <KeyNotSetNotice title="Speech-to-text key not set">
          Echo can&apos;t hear questions until the server has a speech-to-text key.
        </KeyNotSetNotice>
      )}
      {!canAnswer && (
        <KeyNotSetNotice title="Language-model key not set">
          Echo can&apos;t answer questions until the server has a language-model key.
        </KeyNotSetNotice>
      )}

      <section aria-label="Conversation">
        <EmptyState>
          Your question appears here as a bubble you can edit, so you can fix any word Echo heard wrong before it
          answers.
        </EmptyState>
      </section>

      <ul aria-label="Follow-up questions" className="flex flex-wrap gap-2">
        {FOLLOW_UP_KINDS.map((kind) => (
          <li key={kind}>
            <button type="button" disabled className={`${secondaryButton} min-h-11 text-sm`}>
              {FOLLOW_UP_LABELS[kind]}
            </button>
          </li>
        ))}
      </ul>

      <div className="flex flex-col items-center gap-3 pt-2">
        <button
          type="button"
          disabled
          className="flex size-36 flex-col items-center justify-center gap-1 rounded-full bg-accent text-paper opacity-60 shadow-lg ring-8 ring-accent-soft disabled:cursor-not-allowed"
        >
          <MicIcon className="size-14" />
          <span className="font-semibold">Hold to talk</span>
        </button>
        <ComingSoon />
      </div>
    </>
  );
}

function HomeLanguagePicker() {
  return (
    <details className="relative">
      <summary className={`${secondaryButton} min-h-11 cursor-pointer list-none text-sm [&::-webkit-details-marker]:hidden`}>
        + Home language
      </summary>
      <div className="absolute right-0 z-20 mt-2 w-56 space-y-2 rounded-2xl border border-line bg-paper-raised p-3 shadow-lg">
        <p className="text-sm text-ink-soft">Echo can also reply in your home language.</p>
        <ul className="grid grid-cols-2 gap-2">
          {HOME_LANGUAGES.map((language) => (
            <li key={language}>
              <button type="button" disabled className={`${secondaryButton} min-h-11 w-full px-2 text-sm`}>
                {HOME_LANGUAGE_NAMES[language]}
              </button>
            </li>
          ))}
        </ul>
        <ComingSoon />
      </div>
    </details>
  );
}
