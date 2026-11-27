import { LectureTopic } from "@/contracts/lectures";
import { getSpeechToText } from "@/server/adapters";
import { requireSession } from "@/server/auth/session";
import { ComingSoon } from "@/components/coming-soon";
import { KeyNotSetNotice } from "@/components/key-not-set-notice";
import { ScreenHeader } from "@/components/screen-header";
import { card, primaryButton, secondaryButton, textInput } from "@/components/styles";
import { WrongRoleNotice } from "@/components/wrong-role-notice";

const LEVEL_METER_BARS = 24;

export default async function RecordPage({ params }: PageProps<"/classes/[classId]/record">) {
  const { classId } = await params;
  const user = await requireSession();
  if (user.role !== "teacher") return <WrongRoleNotice intendedRole="teacher" backHref={`/classes/${classId}`} />;

  return (
    <>
      <ScreenHeader title="Record a class" subtitle="Echo transcribes as you teach. Publish when you're done." />

      {!getSpeechToText().isConfigured() && (
        <KeyNotSetNotice title="Speech-to-text key not set">
          Recording needs a speech-to-text key on the server to transcribe your class.
        </KeyNotSetNotice>
      )}

      <form className={`${card} space-y-4`}>
        <div className="space-y-2">
          <label htmlFor="topic" className="block font-medium">
            Topic
          </label>
          <input
            id="topic"
            name="topic"
            required
            maxLength={LectureTopic.maxLength ?? undefined}
            placeholder="e.g. Le Chatelier's Principle"
            className={textInput}
          />
        </div>
        <button type="submit" disabled className={`${primaryButton} w-full`}>
          Start class
        </button>
      </form>

      <section aria-label="Recording" className={`${card} space-y-5 text-center`}>
        <p className="font-mono text-5xl font-semibold tabular-nums" aria-label="Elapsed time">
          00:00
        </p>
        <div aria-hidden="true" className="flex h-12 items-end justify-center gap-1">
          {Array.from({ length: LEVEL_METER_BARS }, (_, bar) => (
            <span key={bar} className="h-2 w-1.5 rounded-full bg-line" />
          ))}
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          <button type="button" disabled className={secondaryButton}>
            Pause
          </button>
          <button type="button" disabled className={secondaryButton}>
            End class
          </button>
          <button type="button" disabled className={primaryButton}>
            Publish
          </button>
        </div>
        <ComingSoon />
      </section>
    </>
  );
}
